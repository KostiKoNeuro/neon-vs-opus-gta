// VESPERRA — entry point. Builds the city from data, then runs the render loop.
import * as THREE from 'three';
import { generateCity } from './citydata.js';
import { makeTextures } from './textures.js';
import { buildBuildings } from './buildings.js';
import { buildRoads, buildPlates } from './roads.js';
import { buildTerrain, buildWater, buildTrees, buildLamps, buildScatter, buildStreetFurniture } from './nature.js';
import { buildLandmarks } from './landmarks.js';
import { makeSky, makeLights, makeEnvironment, patchFog, SUN_DIR } from './sky.js';
import { CameraController } from './camera.js';
import { Ambience } from './audio.js';

const $ = (id) => document.getElementById(id);
const status = (s) => { const el = $('loadstep'); if (el) el.textContent = s; };
// yield so the loading text can paint; never wait long if rAF is throttled
const frame = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 30); });

async function main() {
  const t0 = performance.now();
  patchFog();
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xffffff, 0.0003);
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 14000);
  camera.position.set(1250, 150, 1650);

  status('Laying out streets…'); await frame();
  const city = generateCity(1907);

  status('Mixing paint…'); await frame();
  const TX = makeTextures(renderer);

  const sky = makeSky(); scene.add(sky);
  const { sun } = makeLights(scene);
  scene.environment = makeEnvironment(renderer, sky);
  scene.environmentIntensity = 0.36;

  status('Raising buildings…'); await frame();
  const bld = buildBuildings(city, TX); scene.add(bld.group);
  status('Paving roads…'); await frame();
  const roads = buildRoads(city, TX); scene.add(roads.group);
  const plates = buildPlates(city, TX); scene.add(plates.group);
  status('Shaping hills and sea…'); await frame();
  scene.add(buildTerrain(city, TX));
  const water = buildWater(TX, scene.environment); scene.add(water);
  status('Planting trees…'); await frame();
  scene.add(buildTrees(city));
  scene.add(buildLamps(city, TX));
  scene.add(buildScatter(city, TX));
  scene.add(buildStreetFurniture(city));
  status('Building landmarks…'); await frame();
  const lm = buildLandmarks(city, TX, bld.mats, roads.mats); scene.add(lm.group);

  const ctl = new CameraController(camera, renderer.domElement, city);
  const modeNames = { tour: 'Cinematic tour', orbit: 'Orbit', fly: 'Free flight', walk: 'Street level' };
  ctl.onMode = (m) => {
    $('mode').textContent = modeNames[m];
    document.querySelectorAll('[data-mode]').forEach(el => el.classList.toggle('on', el.dataset.mode === m));
  };
  ctl.onMode('tour');

  // shadow camera follows the view; re-rendered only when it moves enough
  const shadowState = { cx: 1e9, cz: 1e9, half: 0 };
  function updateShadow(force) {
    const t = ctl.lookTarget, cp = camera.position;
    const alt = Math.max(5, cp.y);
    const half = THREE.MathUtils.clamp(alt * 1.6 + 120, 160, 1100);
    const fx = ctl.mode === 'walk' ? cp.x : t.x * 0.6 + cp.x * 0.4, fz = ctl.mode === 'walk' ? cp.z : t.z * 0.6 + cp.z * 0.4;
    const step = half / 6;
    const cx = Math.round(fx / step) * step, cz = Math.round(fz / step) * step;
    const qHalf = Math.pow(2, Math.round(Math.log2(half) * 3) / 3);
    if (!force && cx === shadowState.cx && cz === shadowState.cz && qHalf === shadowState.half) return;
    shadowState.cx = cx; shadowState.cz = cz; shadowState.half = qHalf;
    const sc = sun.shadow.camera;
    sc.left = -qHalf; sc.right = qHalf; sc.top = qHalf; sc.bottom = -qHalf; sc.near = 10; sc.far = 5000;
    sc.updateProjectionMatrix();
    sun.target.position.set(cx, 0, cz);
    sun.position.set(cx, 0, cz).addScaledVector(SUN_DIR, 2400);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true;
  }

  const fit = () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', fit);
  let sizeCheck = 0;

  // HUD: district readout + fps
  const maxPR = Math.min(window.devicePixelRatio, 1.5); let pr = maxPR, highCount = 0, dropCheck = null, scalingOff = false, winT = 0, winN = 0;
  let lastD = '', dTimer = 0, fpsAcc = 0, fpsN = 0, fpsT = 0;
  const clock = new THREE.Clock();
  let time = 0;
  function loop() {
    const dt = Math.min(clock.getDelta(), 0.1);
    time += dt;
    if ((sizeCheck -= dt) < 0) {
      sizeCheck = 0.5;
      const s = renderer.getSize(new THREE.Vector2());
      if (s.x !== window.innerWidth || s.y !== window.innerHeight) fit();
    }
    ctl.update(dt);
    updateShadow(false);
    water.userData.update(time);
    sky.material.uniforms.time.value = time;
    sky.position.copy(camera.position);
    lm.update(time);
    if (window.VESPERRA && window.VESPERRA.audio) {
      const p = camera.position;
      const sea = Math.max(0, Math.min(1, (p.z - 380) / 300));
      window.VESPERRA.audio.update(dt, sea, p.y);
    }
    renderer.render(scene, camera);

    fpsAcc += dt; fpsN++; fpsT += dt;
    if (fpsT > 0.5) {
      const fps = fpsN / fpsAcc;
      $('fps').textContent = Math.round(fps) + ' fps' + (pr < maxPR - 0.01 ? ` · ${Math.round(pr * 100)}% res` : '');
      fpsAcc = 0; fpsN = 0; fpsT = 0;
    }
    // dynamic resolution keeps weak GPUs above ~50 fps (decisions on 2 s averages)
    winT += dt; winN++;
    if (winT > 2) {
      const fps = winN / winT; winT = 0; winN = 0;
      if (time > 4 && !document.hidden) {
        if (dropCheck) {
          // lowering resolution did not help -> the cap is vsync/throttling, not the GPU: undo and stop
          if (fps < dropCheck.fps * 1.12) { pr = dropCheck.pr; renderer.setPixelRatio(pr); scalingOff = true; }
          dropCheck = null;
        } else if (!scalingOff) {
          if (fps < 48 && pr > 0.6) { dropCheck = { fps, pr }; pr = Math.max(0.6, pr - 0.15); renderer.setPixelRatio(pr); }
          else if (fps > 58 && pr < maxPR) { highCount++; if (highCount >= 3) { pr = Math.min(maxPR, pr + 0.1); renderer.setPixelRatio(pr); highCount = 0; } }
        }
      }
    }
    dTimer -= dt;
    if (dTimer <= 0) {
      dTimer = 0.4;
      const p = ctl.mode === 'walk' || ctl.mode === 'fly' ? camera.position : ctl.lookTarget;
      const d = city.districts[city.districtAt(p.x, p.z)];
      const name = d ? d.name : '';
      if (name !== lastD) {
        lastD = name;
        const el = $('district'); el.classList.remove('show'); void el.offsetWidth;
        el.innerHTML = `<b>${name}</b>${d && d.desc ? '<span>' + d.desc + '</span>' : ''}`; el.classList.add('show');
      }
    }
    requestAnimationFrame(loop);
  }
  updateShadow(true);
  renderer.compile(scene, camera);
  loop();
  $('loading').classList.add('done');
  setTimeout(() => $('loading').remove(), 1500);
  console.log(`Vesperra ready in ${(performance.now() - t0).toFixed(0)} ms — ${city.buildings.length} buildings, ${city.edges.length} road segments`);

  // Public handle for later stages (traffic, people, player)
  window.VESPERRA = { THREE, city, scene, camera, renderer, controller: ctl, textures: TX };

  setTimeout(() => $('help').classList.add('compact'), 14000);
  const amb = new Ambience();
  const kick = () => amb.start();
  window.addEventListener('pointerdown', kick); window.addEventListener('keydown', kick);
  window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm') amb.toggle(); });
  window.VESPERRA.audio = amb;
  $('help').addEventListener('click', (e) => { const m = e.target.closest('[data-mode]'); if (m) ctl.setMode(m.dataset.mode); });
  window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'h') $('hud').classList.toggle('hidden'); });
}

main().catch(err => { console.error(err); status('Error: ' + err.message); });
