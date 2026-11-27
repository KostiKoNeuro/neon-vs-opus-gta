// VESPERRA — entry point. Builds the city from data, then runs the render loop.
import * as THREE from 'three';
import { generateCity } from './citydata.js';
import { makeTextures } from './textures.js';
import { buildBuildings } from './buildings.js';
import { buildRoads, buildPlates } from './roads.js';
import { buildTerrain, buildWater, buildTrees, buildLamps, buildScatter, buildStreetFurniture } from './nature.js';
import { buildLandmarks } from './landmarks.js';
import { makeSky, makeLights, SkyEnvironment, patchFog, hookScene } from './sky.js';
import { TimeOfDay } from './daynight.js';
import { Traffic } from './traffic.js';
import { People } from './people.js';
import { Life } from './life.js';
import { CameraController } from './camera.js';
import { Ambience } from './audio.js';
import { Game } from './game/game.js';
import { loadModels } from './game/models.js';
import { Post } from './game/post.js';
import { t, applyStatic, onLang, plural } from './game/i18n.js';
void plural;

const $ = (id) => document.getElementById(id);
const status = (s) => { const el = $('loadstep'); if (el) el.textContent = s; };
// yield so the loading text can paint; never wait long if rAF is throttled
const frame = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 30); });

async function main() {
  const t0 = performance.now();
  applyStatic();
  patchFog();
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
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

  status(t('load.streets')); await frame();
  const city = generateCity(1907);

  status(t('load.paint')); await frame();
  const TX = makeTextures(renderer);

  const sky = makeSky(); scene.add(sky);
  const { sun, hemi } = makeLights(scene);
  const skyEnv = new SkyEnvironment(renderer, sky);
  scene.environment = skyEnv.capture();
  scene.environmentIntensity = 0.36;

  status(t('load.buildings')); await frame();
  const bld = buildBuildings(city, TX); scene.add(bld.group);
  status(t('load.roads')); await frame();
  const roads = buildRoads(city, TX); scene.add(roads.group);
  const plates = buildPlates(city, TX); scene.add(plates.group);
  status(t('load.hills')); await frame();
  scene.add(buildTerrain(city, TX));
  const water = buildWater(TX, scene.environment); scene.add(water);
  status(t('load.trees')); await frame();
  scene.add(buildTrees(city));
  const lamps = buildLamps(city, TX); scene.add(lamps);
  scene.add(buildScatter(city, TX));
  const furniture = buildStreetFurniture(city); scene.add(furniture);
  status(t('load.landmarks')); await frame();
  const lm = buildLandmarks(city, TX, bld.mats, roads.mats); scene.add(lm.group);

  await loadModels(status);
  status(t('load.city')); await frame();
  const traffic = new Traffic(city, scene, TX, furniture.userData.signalLamps);
  const people = new People(city, scene, traffic, TX);
  traffic.pedSource = () => people.crossing;
  const life = new Life(city, scene, TX);
  const tod = new TimeOfDay({ renderer, scene, sun, hemi, sky, env: skyEnv, water, bmats: bld.mats, lamps: lamps.userData });
  tod.update(0, 0);
  hookScene(scene);

  const ctl = new CameraController(camera, renderer.domElement, city);
  ctl.onMode = (m) => {
    if (m === 'tour' || m === 'orbit' || m === 'fly' || m === 'walk') { ctl.lastShownMode = m; $('mode').textContent = t('mode.' + m); }
    document.querySelectorAll('[data-mode]').forEach(el => el.classList.toggle('on', el.dataset.mode === m));
  };
  ctl.onMode('tour');

  // shadow camera follows the view; re-rendered only when it moves enough
  const shadowState = { cx: 1e9, cz: 1e9, half: 0, dir: new THREE.Vector3(), t: 0 };
  function updateShadow(force) {
    const L = tod.lightDir;
    const dirMoved = L.angleTo(shadowState.dir) > 0.004 && time - shadowState.t > 0.25;
    const t = ctl.lookTarget, cp = camera.position;
    const alt = Math.max(5, cp.y);
    const half = THREE.MathUtils.clamp(alt * 1.6 + 120, 160, 1100);
    const near = ctl.mode === 'walk' || ctl.mode === 'game';
    const fx = near ? cp.x : t.x * 0.6 + cp.x * 0.4, fz = near ? cp.z : t.z * 0.6 + cp.z * 0.4;
    const step = half / (ctl.mode === 'game' ? 4 : 6);   // in game: fewer shadow-map refreshes while driving
    const cx = Math.round(fx / step) * step, cz = Math.round(fz / step) * step;
    const qHalf = Math.pow(2, Math.round(Math.log2(half) * 3) / 3);
    if (!force && !dirMoved && cx === shadowState.cx && cz === shadowState.cz && qHalf === shadowState.half) return;
    shadowState.cx = cx; shadowState.cz = cz; shadowState.half = qHalf; shadowState.dir.copy(L); shadowState.t = time;
    const sc = sun.shadow.camera;
    sc.left = -qHalf; sc.right = qHalf; sc.top = qHalf; sc.bottom = -qHalf; sc.near = 10; sc.far = 5000;
    sc.updateProjectionMatrix();
    sun.target.position.set(cx, 0, cz);
    sun.position.set(cx, 0, cz).addScaledVector(L, 2400);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true;
  }

  const fit = () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (post) post.resize();
  };
  let post = null;
  window.addEventListener('resize', fit);
  let sizeCheck = 0;

  // HUD: district readout + fps
  // stage 4: render at 1 css px (laptops with 125-150% scaling used to pay 1.5-2.25x the pixels)
  const maxPR = 1; let pr = maxPR, lowWin = 0, highCount = 0, dropCheck = null, scalingOff = false, winT = 0, winN = 0;
  let lastD = '', dTimer = 0, fpsAcc = 0, fpsN = 0, fpsT = 0;
  const clock = new THREE.Clock();
  let time = 0, wasTour = true, clockT = 0, game = null;
  function loop() {
    const dt = Math.min(clock.getDelta(), 0.1);
    time += dt;
    if ((sizeCheck -= dt) < 0) {
      sizeCheck = 0.5;
      const s = renderer.getSize(new THREE.Vector2());
      if (s.x !== window.innerWidth || s.y !== window.innerHeight) fit();
    }
    const TR = game && game.trailer && game.trailer.active;
    if (TR) {
      // the trailer: fixed steps on the soundtrack's clock
      game.trailer.frame((h, st) => { tod.update(h, st); traffic.update(h, camera, tod); people.update(h, camera, tod); life.update(h, st, camera, tod); });
      wasTour = false;
    } else {
    ctl.update(dt);
    if (game) game.update(dt);
    if (ctl.mode === 'tour') tod.setHour(ctl.tourHour());
    else if (wasTour) tod.paused = false;
    wasTour = ctl.mode === 'tour';
    tod.update(ctl.mode === 'tour' ? 0 : dt, time);
    traffic.update(dt, camera, tod);
    people.update(dt, camera, tod);
    life.update(dt, time, camera, tod);
    }
    const vt = TR ? game.trailer.simT + 500 : time;
    updateShadow(false);
    water.userData.update(vt);
    sky.material.uniforms.time.value = vt;
    sky.position.copy(camera.position);
    lm.update(vt);
    if (window.VESPERRA && window.VESPERRA.audio && !TR) {
      const p = camera.position;
      const sea = Math.max(0, Math.min(1, (p.z - 380) / 300));
      window.VESPERRA.audio.update(dt, sea, p.y);
    }
    if (post && window.innerWidth > 0 && window.innerHeight > 0) {
      const G = game, car = G && G.state === 'play' && G.player.car;
      post.grade.uniforms.uSpeed.value = TR ? G.trailer.speedFx || 0 : car ? Math.min(1, Math.max(0, (car.speed - 24) / 30) + (G.boosting ? 0.5 : 0)) : 0;
      post.grade.uniforms.uNight.value = tod.night;
      post.render(dt);
    } else renderer.render(scene, camera);

    fpsAcc += dt; fpsN++; fpsT += dt;
    if (fpsT > 0.5) {
      const fps = fpsN / fpsAcc;
      $('fps').textContent = t('fps', Math.round(fps)) + (pr < maxPR - 0.01 ? ' · ' + t('fps.res', Math.round(pr * 100)) : '') + ' · ' + t('fps.cars', traffic.activeCount) + ' · ' + t('fps.people', people.activeCount);
      fpsAcc = 0; fpsN = 0; fpsT = 0;
    }
    // dynamic resolution keeps weak GPUs above ~50 fps (decisions on 2 s averages)
    winT += dt; winN++;
    if (winT > 2) {
      const fps = winN / winT; winT = 0; winN = 0;
      if (time > 4 && !document.hidden && !TR) {
        // resolution already at its floor (or not helping) and still slow: lighter effects
        if (fps < 45 && (scalingOff || pr <= 0.61) && !dropCheck && game && game.state === 'play' && game.lowerQuality && !game.manualGfx) { lowWin++; if (lowWin >= (game.quality > 1 ? 2 : 4)) { lowWin = 0; game.lowerQuality(); } }
        else lowWin = 0;
        if (dropCheck) {
          // lowering resolution did not help -> the cap is vsync/throttling, not the GPU: undo and stop
          if (fps < dropCheck.fps * 1.12) { pr = dropCheck.pr; renderer.setPixelRatio(pr); if (post) post.resize(); scalingOff = true; }
          dropCheck = null;
        } else if (!scalingOff) {
          if (fps < 48 && pr > 0.6) { dropCheck = { fps, pr }; pr = Math.max(0.6, pr - 0.15); renderer.setPixelRatio(pr); if (post) post.resize(); }

          else if (fps > 58 && pr < maxPR && !(game && game.quality < 2)) { highCount++; if (highCount >= 3) { pr = Math.min(maxPR, pr + 0.1); renderer.setPixelRatio(pr); if (post) post.resize(); highCount = 0; } }
        }
      }
    }
    if ((clockT -= dt) <= 0) { clockT = 0.25; $('clock').textContent = tod.clock + (tod.paused && ctl.mode !== 'tour' ? ' ❚❚' : ''); }
    dTimer -= dt;
    if (dTimer <= 0) {
      dTimer = 0.4;
      const p = ctl.mode === 'walk' || ctl.mode === 'fly' || ctl.mode === 'game' ? camera.position : ctl.lookTarget;
      const d = city.districts[city.districtAt(p.x, p.z)];
      const key = d ? city.districtAt(p.x, p.z) : '';
      const name = key ? t('d.' + key) : '';
      if (name !== lastD) {
        lastD = name; const desc = key ? t('dd.' + key) : '';
        const el = $('district'); el.classList.remove('show'); void el.offsetWidth;
        el.innerHTML = `<b>${name}</b>${desc ? '<span>' + desc + '</span>' : ''}`; el.classList.add('show');
      }
    }
    schedule();
  }
  // next frame on rAF; a slow timer keeps the city alive if rAF stalls (hidden/embedded views)
  function schedule() { let done = false; const go = () => { if (done) return; done = true; loop(); }; requestAnimationFrame(go); setTimeout(go, 100); }
  updateShadow(true);
  try { post = new Post(renderer, scene, camera); } catch (e) { console.warn('post-processing off:', e.message); post = null; }
  renderer.compile(scene, camera);
  loop();
  $('loading').classList.add('done');
  setTimeout(() => $('loading').remove(), 1500);
  console.log(`Vesperra ready in ${(performance.now() - t0).toFixed(0)} ms — ${city.buildings.length} buildings, ${city.edges.length} road segments`);

  // Public handle for later stages (traffic, people, player)
  window.VESPERRA = { THREE, city, scene, camera, renderer, controller: ctl, textures: TX, traffic, people, life, timeOfDay: tod };

  setTimeout(() => $('help').classList.add('compact'), 14000);
  const amb = new Ambience();
  game = new Game(window.VESPERRA, amb);
  window.VESPERRA.game = game; window.VESPERRA.post = post; game.post = post;
  const playing = () => game && game.state !== 'watch';
  const kick = () => amb.start();
  window.addEventListener('pointerdown', kick); window.addEventListener('keydown', kick);
  window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm') amb.toggle(); });
  window.VESPERRA.audio = amb;
  if (/[?&]trailer\b/.test(location.search)) game.trailer.start();
  onLang(() => { ctl.onMode(ctl.lastShownMode || 'tour'); lastD = ''; dTimer = 0; });
  $('help').addEventListener('click', (e) => { const m = e.target.closest('[data-mode]'); if (m) ctl.setMode(m.dataset.mode); });
  window.addEventListener('keydown', (e) => { if (!playing() && e.key.toLowerCase() === 'h') $('hud').classList.toggle('hidden'); });
  // time of day: N jumps to the next moment of the day, [ ] scrub an hour, P pauses the clock
  const leaveTour = () => { if (ctl.mode === 'tour') ctl.setMode('orbit'); };
  const flash = (txt) => { const el = $('timeflash'); el.textContent = txt; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (playing()) return;
    if (k === 'n') { leaveTour(); const kt = tod.nextKey(); flash(tod.clock + (kt ? ' · ' + t('tod.' + kt[1]) : '')); }
    if (k === ']' || k === '=' || k === '+') { leaveTour(); tod.step(1); flash(tod.clock); }
    if (k === '[' || k === '-') { leaveTour(); tod.step(-1); flash(tod.clock); }
    if (k === 'p') { leaveTour(); tod.paused = !tod.paused; flash(tod.paused ? t('time.paused', tod.clock) : t('time.flow')); }
  });
}

main().catch(err => { console.error(err); status(t('load.error', err.message)); });
