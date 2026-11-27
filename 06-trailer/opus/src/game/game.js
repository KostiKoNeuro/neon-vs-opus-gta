// VESPERRA: LAST LIGHT — the game layer on top of the living city.
// Owns the player (on foot and behind the wheel), the camera, collisions,
// damage, death and arrest, the title screen and pause menu, and ties the
// police, missions, effects and HUD together.
import * as THREE from 'three';
import { World, SPECS, initPhys, stepCar, collideCars } from './physics.js';
import { FX, Beacons, SFX } from './fx.js';
import { HUD } from './hud.js';
import { Police } from './police.js';
import { Missions } from './missions.js';
import { makeFigure, animateFigure, HERO_LOOK } from './actors.js';
import { T } from '../citydata.js';
import { Props } from './props.js';
import { Crowd } from './crowd.js';
import { InstanceCuller } from './cull.js';
import { t, getLang, setLang, onLang, fmtMoney, fmtDist, carName, capName, nowrapKeys } from './i18n.js';
import { MapUI, GPS } from './map.js';
import { Trailer } from './trailer.js';

const clamp = THREE.MathUtils.clamp;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const GAME_NAME = 'LAST LIGHT';

export class Game {
  constructor(V, amb) {
    this.V = V; this.city = V.city; this.scene = V.scene; this.camera = V.camera; this.traffic = V.traffic; this.people = V.people; this.tod = V.timeOfDay; this.ctl = V.controller;
    this.world = new World(this.city);
    this.fx = new FX(this.scene); this.beacons = new Beacons(this.scene);
    this.sfx = new SFX(amb);
    this.hud = new HUD(this.city);
    this.traffic.vehicles.forEach((v, i) => { v.vid = i; });
    this.state = 'title';
    this.money = 0; this.time = 0; this.timeScale = 1;
    this.keys = new Set(); this.mdx = 0; this.mdy = 0; this.mouseT = 9; this.lmb = false; this.rmb = false; this.clickQ = false;
    this.yaw = 0; this.pitch = 0.18; this.shake = 0;
    this.player = { x: 0, y: 0.15, z: 0, vx: 0, vz: 0, vy: 0, h: 0, hp: 100, car: null, dead: false, speed: 0, air: false, punchT: 0, downT: 0, cuffT: 0, bustK: 0, aim: 0, shootT: 0 };
    this.fig = makeFigure(HERO_LOOK); this.fig.visible = false; this.scene.add(this.fig);
    this.police = new Police(this);
    this.mission = new Missions(this);
    this.buildMenus();
    this.listen();
    this.hpRegenT = 0;
    this.mode = 'story'; this.nitro = 1; this.lowG = false; this.slowmo = false;
    this.props = new Props(this);
    this.crowd = new Crowd(this, 10);
    this.culler = new InstanceCuller(this.scene, [this.traffic.signalLamps]);
    // real headlights for the player's car (always in the scene so it never forces a shader rebuild)
    this.headL = new THREE.SpotLight(0xfff0d8, 0, 75, 0.62, 0.55, 1.1);
    this.headL.target = new THREE.Object3D(); this.scene.add(this.headL, this.headL.target);
    this.quality = 2;
    this.placeRamps();
    this.speedFx = document.createElement('canvas'); this.speedFx.id = 'g-streaks'; document.body.appendChild(this.speedFx);
    this.tut = { t: 0, shown: {} };
    this.amb = amb;
    this.gps = new GPS(this.world, this.city);
    this.mapUI = new MapUI(this);
    this.waypoint = null; this.wpRoute = null; this.goalRoute = null; this.routeT = 0;
    onLang(() => this.relang());
    this.trailer = new Trailer(this);
  }
  // ---------------------------------------------------------- language --
  relang() {
    this.renderMenus();
    this.hud.relabel();
    const toys = document.getElementById('g-toys'); if (toys) toys.innerHTML = nowrapKeys(t('free.toys'));
    if (this.nitroEl) this.nitroEl.title = t('hud.nitro');
    if (this.state === 'pause') document.getElementById('g-pinfo').innerHTML = this.mission.summary();
    if (this.mapUI.open) { this.mapUI.relabel(); this.mapUI.draw(); }
    const tut = document.getElementById('g-tut'); if (tut && this.tutKey) tut.innerHTML = t(this.tutKey);
  }
  toggleSound() { if (!this.amb) return; this.amb.toggle(); this.hud.toast(this.amb.on ? t('sound.on') : t('sound.off')); this.renderMenus(); }
  // ------------------------------------------------------------- map ----
  openMap() {
    if (this.state !== 'play' && this.state !== 'pause') return;
    this.menus.p.classList.remove('on');
    this.state = 'map';
    if (document.pointerLockElement) document.exitPointerLock();
    this.sfx.loop(-1, 0, 0, 0, 0);
    this.keys.clear();
    this.updateRoutes(true);
    this.mapUI.show(true);
  }
  closeMap() { this.mapUI.show(false); this.state = 'pause'; this.resume(); }
  setWaypoint(x, z) {
    if (this.waypoint && this.waypoint.b) this.beacons.remove(this.waypoint.b);
    if (x === null || x === undefined) { if (this.waypoint) this.hud.toast(t('map.wpCleared'), '#c86bff'); this.waypoint = null; this.wpRoute = null; return; }
    let y = this.world.surface(x, z, 0); if (y > 1e5) y = 0;
    const sn = this.gps.snap(x, z);
    this.waypoint = { x, z, rx: sn.x, rz: sn.z, b: this.beacons.add(x, y, z, 3.4, 0xc86bff, 70) };
    this.updateRoutes(true);
    this.wpLen = this.wpRoute ? this.wpRoute.len : Math.hypot(x - this.player.x, z - this.player.z);
  }
  // where the story wants you to go right now (for the GPS line)
  goalPoint() {
    if (this.mode !== 'story') return null;
    const M = this.mission;
    if (M.active) { if (M.marker) return M.marker; if (M.target && M.target.active) return M.target; return null; }
    return M.giver || null;
  }
  updateRoutes(force) {
    this.routeT -= 1 / 30;
    if (!force && this.routeT > 0) return;
    this.routeT = 0.25;
    const p = this.player, G = this.goalPoint();
    this.goalRoute = G && Math.hypot(G.x - p.x, G.z - p.z) > 25 ? this.gps.route(p.x, p.z, G.x, G.z) : null;
    if (this.goalRoute) this.goalRoute.color = '#ffd23a';
    const W = this.waypoint;
    if (W) {
      if ((Math.hypot(W.x - p.x, W.z - p.z) < (p.car ? 16 : 8) || Math.hypot(W.rx - p.x, W.rz - p.z) < (p.car ? 14 : 6)) && this.state === 'play') { this.hud.toast('<b style="color:#e3b2ff">' + t('map.wpArrive') + '</b>', '#c86bff'); this.sfx.pickup(); this.beacons.remove(W.b); this.waypoint = null; this.wpRoute = null; return; }
      this.wpRoute = this.gps.route(p.x, p.z, W.x, W.z);
      if (this.wpRoute) this.wpRoute.color = '#d58cff';
    } else this.wpRoute = null;
  }
  mapBlips(full) {
    const P = this.police, blips = this.mode === 'story' ? this.mission.blips() : [];
    if (full) for (const b of blips) b.edge = false;
    const flash = (this.time * 4 | 0) % 2;
    for (const u of P.units) blips.push({ x: u.v.x, z: u.v.z, color: flash ? '#ff3b3b' : '#3b7bff', r: 4.5 });
    for (const o of P.officers) if (!o.inCar && !o.leave) blips.push({ x: o.x, z: o.z, color: '#3b7bff', r: 3 });
    if (P.heli.on) blips.push({ x: P.heli.x, z: P.heli.z, color: '#9fd0ff', r: 5, shape: 'sq' });
    return blips;
  }
  mapTutorial(i) { if (i === 1 && this.tut) this.tutCard('map', 'tut.map', 11); }
  // stunt ramps on the beach, in the piazza and on the Sunspire plaza
  placeRamps() {
    const W = this.world, c = this.city, P = this.props;
    const spots = [];
    for (let x = -60; x < 1400; x += 120) spots.push([x, 612, Math.PI / 2]);
    const L = c.landmarks;
    if (L && L.oldPlaza) spots.push([(L.oldPlaza.x0 + L.oldPlaza.x1) / 2, (L.oldPlaza.z0 + L.oldPlaza.z1) / 2 + 12, 0]);
    if (L && L.spirePlaza) spots.push([(L.spirePlaza.x0 + L.spirePlaza.x1) / 2 + 14, (L.spirePlaza.z0 + L.spirePlaza.z1) / 2, Math.PI / 2]);
    this.rampSpots = [];
    for (const [x, z, h] of spots) {
      const g = W.surface(x, z, 0); if (g > 3 || g < -0.9) continue;
      let ok = true;
      for (let dz = -7; dz <= 7 && ok; dz += 3.5) for (let dx = -4; dx <= 4; dx += 4) { const gg = W.surface(x + dx, z + dz, 0); if (gg > 1e5 || Math.abs(gg - g) > 1.2) ok = false; }
      if (!ok) continue;
      P.addRamp(x, z, h);
      this.rampSpots.push({ x, z });
    }
  }

  // -------------------------------------------------------------- menus --
  buildMenus() {
    const t0 = document.createElement('div'); t0.id = 'g-title'; t0.className = 'g-menu on';
    document.body.appendChild(t0);
    const p = document.createElement('div'); p.id = 'g-pause'; p.className = 'g-menu';
    document.body.appendChild(p);
    const w = document.createElement('div'); w.id = 'g-watch';
    document.body.appendChild(w);
    const st = document.createElement('style');
    st.textContent = `.g-langsw { position: absolute; left: 22px; top: 18px; display: flex; gap: 0; border: 1px solid rgba(255,220,180,.5); border-radius: 999px; overflow: hidden; background: rgba(30,15,40,.55); pointer-events: auto; }
      .g-langsw span { padding: 6px 14px; font-size: 13px; letter-spacing: .12em; cursor: pointer; opacity: .75; }
      .g-langsw span.on { background: rgba(255,150,90,.55); opacity: 1; font-weight: 600; }
.g-trl { border-color: rgba(255,200,120,.8) !important; background: rgba(255,150,60,.28) !important; font-weight: 600; letter-spacing: .16em !important; }
      .g-langsw span:hover { opacity: 1; } .g-langsw em { font-style: normal; font-size: 10px; letter-spacing: .2em; opacity: .7; padding: 8px 4px 0 12px; }
      body.lang-ru #g-title .n { font-size: clamp(40px, 7.4vw, 104px); letter-spacing: .08em; margin-right: -.08em; }
      body.lang-ru #g-title .p { max-width: 780px; }
      body.lang-ru #g-title .start { font-size: 16px; letter-spacing: .18em; }
      body.lang-ru .g-ctl { gap: 4px 26px; }
      @media (max-width: 760px) { .g-ctl { grid-template-columns: auto auto; } }
      @media (max-height: 560px) { #g-title { padding-top: 6vh; } #g-title .start { margin-top: 3vh; } .g-ctl { font-size: 11.5px; padding: 8px 14px; bottom: 2vh; } #g-title .p { font-size: 16px; } #g-pause h2 { font-size: 30px; margin-bottom: 10px; } #g-pause .col { gap: 6px; } #g-pause .g-btn { padding: 6px 16px; font-size: 14px; } #g-pause .info { margin-top: 10px; } }`;
    document.head.appendChild(st);
    const fps = document.createElement('div'); fps.id = 'g-fpsg'; this.hud.root.appendChild(fps);
    const act = (a) => {
      if (a === 'resume' || a === 'back') this.resume();
      if (a === 'free') this.start('free');
      if (a === 'gfx') { this.setQuality((this.quality + 2) % 3); this.manualGfx = true; }
      if (a === 'switch') this.setMode(this.mode === 'free' ? 'story' : 'free');
      if (a === 'watch') this.watch('tour');
      if (a === 'fly') this.watch('fly');
      if (a === 'map') this.openMap();
      if (a === 'trailer') this.trailer.start();
      if (a === 'sound') this.toggleSound();
      if (a === 'lang') setLang(getLang() === 'ru' ? 'en' : 'ru');
      if (a === 'lang-en') setLang('en');
      if (a === 'lang-ru') setLang('ru');
      if (a === 'skip') { const k = this.tod.nextKey(); this.hud.toast(t('skip.to', this.tod.clock + (k ? ' · ' + t('tod.' + k[1]) : ''))); }
    };
    for (const el of [t0, p, w]) el.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) { e.stopPropagation(); act(b.dataset.act); } else if (el === t0) this.start('story'); });
    this.menus = { t: t0, p, w };
    this.renderMenus();
    this.oldHud(false);
  }
  renderMenus() {
    const { t: t0, p, w } = this.menus, ru = getLang() === 'ru';
    const sw = `<div class="g-langsw"><em>${t('title.lang')}</em><span data-act="lang-en" class="${ru ? '' : 'on'}">EN</span><span data-act="lang-ru" class="${ru ? 'on' : ''}">RU</span></div>`;
    t0.innerHTML = `${sw}<div class="k">${t('title.kicker')}</div><div class="n">${t('title.name')}</div>
      <div class="p">${t('title.pitch')}</div>
      <div class="start">${t(this.started ? 'title.continue' : 'title.start')}</div>
      <div class="g-links"><span class="g-btn g-free" data-act="free">${t('title.free')}</span></div>
      <div class="g-links"><span class="g-btn g-trl" data-act="trailer">${t('title.trailer')}</span><span class="g-btn" data-act="watch">${t('title.watch')}</span><span class="g-btn" data-act="fly">${t('title.fly')}</span></div>
      <div class="g-ctl">${t('ctl.grid')}</div>`;
    const sound = this.amb ? this.amb.on : true;
    p.innerHTML = `${sw}<h2>${t('pause.title')}</h2><div class="col">
      <span class="g-btn" data-act="resume">${t('pause.resume')}</span>
      <span class="g-btn" data-act="map">${t('pause.map')}</span>
      <span class="g-btn" data-act="switch" id="g-switch">${t(this.mode === 'free' ? 'pause.toStory' : 'pause.toFree')}</span>
      <span class="g-btn" data-act="gfx" id="g-gfx">${t('pause.gfx', t('gfx.' + (this.quality ?? 2)))}</span>
      <span class="g-btn" data-act="sound">${t('pause.sound', t(sound ? 'on' : 'off'))}</span>
      <span class="g-btn" data-act="watch">${t('pause.watch')}</span>
      <span class="g-btn" data-act="fly">${t('pause.fly')}</span>
      <span class="g-btn" data-act="skip">${t('pause.skip')}</span></div>
      <div class="info" id="g-pinfo">${this.state === 'pause' ? this.mission.summary() : ''}</div>
      <div class="info">${t('pause.keys').split(' · ').map(x => `<span style="white-space:nowrap">${x}</span>`).join(' · ')}</div>`;
    w.innerHTML = `<span class="g-btn" data-act="back">${t('watch.back')}</span>`;
    const ld = document.querySelector('#loading .t'); if (ld) { ld.textContent = t('load.title'); document.querySelector('#loading .s').textContent = t('load.sub'); }
  }
  oldHud(on) { for (const id of ['title', 'help', 'mode']) { const e = document.getElementById(id); if (e) e.style.display = on ? '' : 'none'; } }
  start(mode = 'story') {
    if (this.state === 'play') return;
    this.menus.t.classList.remove('on');
    if (!this.started) {
      this.started = true;
      this.tod.setHour(17.45); this.tod.paused = false; this.tod.rate = 1 / 42;
      const s = this.mission.startPoint();
      this.spawnAt(s.x, s.z, s.h);
      this.money = 150;
      this.mode = mode;
      if (mode === 'story') this.mission.begin(); else this.enterFree();
    } else if (mode !== this.mode) { this.setMode(mode); return; }
    this.resume();
  }
  // weak GPU: step down once resolution scaling is already at its floor
  lowerQuality() { if (this.quality > 0) { this.setQuality(this.quality - 1); console.log('Graphics lowered to', ['low', 'medium', 'high'][this.quality]); } }
  // 2 high: bloom, 2048 shadows, full crowd · 1 medium: no bloom, 1024 shadows, thinner crowd · 0 low: no shadows
  setQuality(q) {
    const R = this.V.renderer, was = this.quality;
    this.quality = q;
    if (this.post) this.post.setBloom(q >= 2);
    const sun = this.scene.children.find(o => o.isDirectionalLight && o.castShadow);
    const size = q >= 2 ? 2048 : 1024;
    if (sun && sun.shadow.mapSize.x !== size) { if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(size, size); R.shadowMap.needsUpdate = true; }
    const sh = q >= 1;
    if (R.shadowMap.enabled !== sh) { R.shadowMap.enabled = sh; R.shadowMap.needsUpdate = true; this.scene.traverse(o => { if (o.material) { const m = Array.isArray(o.material) ? o.material : [o.material]; m.forEach(x => { x.needsUpdate = true; }); } }); }
    this.crowd.setMax([5, 8, 10][q]);
    this.people.densK = [0.3, 0.45, 0.65][q]; this.traffic.densK = [0.6, 0.6, 0.8][q];
    const b = document.getElementById('g-gfx'); if (b) b.textContent = t('pause.gfx', t('gfx.' + q));
    void was;
  }
  // ---------------------------------------------------------- free mode --
  setMode(m) {
    if (m !== this.mode) {
      this.mode = m;
      if (m === 'free') this.enterFree();
      else {
        this.lowG = false; this.slowmo = false; this.timeScale = 1; this.hud.objective(''); this.showToys(false);
        if (this.player.car) this.player.car.invuln = false;
        this.mission.offerNext(); this.hud.toast(t('story.back'));
      }
      document.getElementById('g-switch').textContent = t(m === 'free' ? 'pause.toStory' : 'pause.toFree');
    }
    this.resume();
  }
  enterFree() {
    this.police.clear(true);
    if (this.mission.active) this.mission.fail(t('job.free'));
    this.mission.removeGiver(); this.mission.clearMarker();
    if (this.player.car) this.player.car.invuln = true;
    this.hud.banner(t('free.banner'), t('free.bannerSub'), 4.5, '#6be3c8');
    document.getElementById('g-switch').textContent = t('pause.toStory');
    this.showToys(true);
  }
  showToys(on) {
    let el = document.getElementById('g-toys');
    if (!el) {
      el = document.createElement('div'); el.id = 'g-toys';
      el.innerHTML = nowrapKeys(t('free.toys'));
      this.hud.root.appendChild(el);
    }
    el.style.display = on && this.mode === 'free' ? 'block' : 'none';
  }
  freeHud() { this.hud.objective(nowrapKeys(t('free.obj'))); }
  freeKey(k) {
    const types = { 1: 'sport', 2: 'race', 3: 'luxury', 4: 'suv', 5: 'sedan', 6: 'compact', 7: 'taxi', 8: 'police', 9: 'van', 0: 'bus' };
    if (k in types) { let t = types[k]; if (k === '0' && this.lastSpawn === 'bus') t = 'truck'; this.lastSpawn = t; this.spawnCar(t); return; }
    const p = this.player;
    if (k === 'tab') { const el = document.getElementById('g-toys'); this.showToys(!el || el.style.display === 'none'); }
    if (k === 'k') { const h = p.car ? p.car.heading : p.h; const d = p.car ? 20 + p.car.speed * 0.7 : 9; this.props.addRamp(p.x + Math.sin(h) * d, p.z + Math.cos(h) * d, h); this.hud.toast(t('free.ramp')); }
    if (k === 'j') {
      const h = p.car ? p.car.heading : p.h, d = p.car ? 24 : 8;
      const cx = p.x + Math.sin(h) * d, cz = p.z + Math.cos(h) * d;
      for (let i = -4; i <= 4; i++) for (let j = 0; j < 2; j++) { const it = this.props.add(j ? 'box' : 'cone', cx + Math.cos(h) * i * 0.9 + Math.sin(h) * j * 1.3, cz - Math.sin(h) * i * 0.9 + Math.cos(h) * j * 1.3, h); if (it) { it.toy = true; it.life = 120; } }
      this.hud.toast(t('free.cones'));
    }
    if (k === 'g') { this.lowG = !this.lowG; this.hud.toast(t(this.lowG ? 'free.lowg1' : 'free.lowg0')); }
    if (k === 'x') { this.slowmo = !this.slowmo; this.timeScale = this.slowmo ? 0.35 : 1; this.hud.toast(t(this.slowmo ? 'free.slow1' : 'free.slow0')); }
    if (k === 'n') { const kt = this.tod.nextKey(); this.hud.toast(t('skip.to', this.tod.clock + (kt ? ' &middot; ' + t('tod.' + kt[1]) : ''))); }
    if (k === 't') {
      const L = this.city.landmarks || {}, be = this.world.bridge, P = this.mission.P;
      const spots = [{ x: 300, z: 604, h: Math.PI / 2, n: 'tp.beach' }];
      if (L.oldPlaza) spots.push({ x: (L.oldPlaza.x0 + L.oldPlaza.x1) / 2, z: L.oldPlaza.z0 + 8, h: 0, n: 'tp.piazza' });
      spots.push({ x: be.x, z: be.z0 - 25, h: 0, n: 'tp.bridge' });
      if (P.garage) spots.push({ x: P.garage.x, z: P.garage.z, h: 0, n: 'tp.jacaranda' });
      if (P.docks) spots.push({ x: P.docks.x, z: P.docks.z, h: 0, n: 'tp.docks' });
      this.tpI = ((this.tpI ?? -1) + 1) % spots.length;
      const sp = spots[this.tpI];
      this.teleport(sp.x, sp.z, sp.h); this.hud.toast(t('free.tp', t(sp.n)));
    }
  }
  teleport(x, z, h) {
    const p = this.player, W = this.world;
    let bx = x, bz = z, found = false;
    for (let r = 0; r < 80 && !found; r += 3) for (let a = 0; a < 6.28 && !found; a += 0.5) {
      const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r, g = W.surface(tx, tz, 0);
      if (g < 3 && !W.blocked(tx, tz, g, 0.5, 2.6) && !W.blocked(tx + 2, tz, g, 0.5, 0.5) && !W.blocked(tx - 2, tz, g, 0.5, 0.5) && !W.blocked(tx, tz + 3, g, 0.5, 0.5) && !W.blocked(tx, tz - 3, g, 0.5, 0.5)) { bx = tx; bz = tz; found = true; }
    }
    if (p.car) { const v = p.car; v.x = bx; v.z = bz; v.y = W.surface(bx, bz, 0); v.heading = h; v.vx = v.vz = 0; v.av = 0; v.air = false; v.vy = 0; v.gPrev = undefined; }
    p.x = bx; p.z = bz; p.y = W.surface(bx, bz, 0); this.yaw = h; this.chaseYaw = h; this.camD = undefined; this.camTgt = null;
  }
  spawnCar(type) {
    const p = this.player, tr = this.traffic, W = this.world;
    let v = tr.vehicles.find(c => c.type === type && !c.active && !c.ctrl);
    if (!v) v = tr.vehicles.find(c => c.type === type && c.ctrl === 'phys' && c !== p.car && Math.hypot(c.x - p.x, c.z - p.z) > 60);
    if (!v) { this.hud.toast(t('free.noCar', carName(type))); return; }
    if (this.entering) return;
    const old = p.car;
    let h = old ? old.heading : p.h;
    let x = p.x, z = p.z;
    if (!old) {
      // on foot: the car appears in the nearest lane, pointing the way you face
      const e = W.nearestEdge(p.x, p.z);
      if (e && Math.hypot(e.axis === 'x' ? p.x - e.x0 : 0, e.axis === 'x' ? 0 : p.z - e.z0) < 30) {
        const lane = e.width / 4;
        if (e.axis === 'x') { const dir = Math.cos(h) >= 0 ? 1 : -1; h = dir > 0 ? 0 : Math.PI; x = e.x0 - dir * lane; z = Math.min(Math.max(p.z, Math.min(e.z0, e.z1) + 8), Math.max(e.z0, e.z1) - 8); }
        else { const dir = Math.sin(h) >= 0 ? 1 : -1; h = dir > 0 ? Math.PI / 2 : -Math.PI / 2; z = e.z0 + dir * lane; x = Math.min(Math.max(p.x, Math.min(e.x0, e.x1) + 8), Math.max(e.x0, e.x1) - 8); }
        // clear the spot of traffic
        this.traffic.hash.query(x, z, 6, (o) => { if (o.kind === 'car' && !o.ctrl && Math.hypot(o.x - x, o.z - z) < 6) this.traffic.deactivate(o); });
      } else { x += Math.sin(h) * 3.5; z += Math.cos(h) * 3.5; if (W.blocked(x, z, p.y, 1, 1)) { x = p.x; z = p.z; } }
    }
    if (v.active && v.ctrl === 'phys') tr.release(v);
    tr.claim(v, 'player'); v.reserved = true;
    v.x = x; v.z = z; v.y = W.surface(x, z, p.y); if (v.y > 1e5) v.y = p.y;
    v.heading = h; v.speed = old ? old.speed : 0; v.hp = null; v.wreck = false; v.burn = 0; v.invuln = true; v.siren = false;
    initPhys(v);
    if (old) { v.vx = old.vx; v.vz = old.vz; old.invuln = false; tr.release(old); }
    p.car = v; this.fig.visible = false; this.sfx.door(); this.enterT = this.time;
    this.hud.toast(t('free.spawned', capName(SPECS[type] ? type : 'sedan')));
  }

  resume() {
    this.state = 'play';
    if (this.people.densK === undefined) { this.people.densK = 0.65; this.traffic.densK = 0.8; }
    this.menus.p.classList.remove('on'); this.menus.w.classList.remove('on'); this.menus.t.classList.remove('on');
    this.ctl.locked = true; this.ctl.orbit.enabled = false; this.ctl.mode = 'game';
    if (document.pointerLockElement) document.exitPointerLock();
    this.oldHud(false);
    this.hud.show(true);
    this.keys.clear();
  }
  pause() {
    if (this.state !== 'play') return;
    this.state = 'pause';
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('g-pinfo').innerHTML = this.mission.summary();
    this.menus.p.classList.add('on');
    this.sfx.loop(-1, 0, 0, 0, 0);
  }
  watch(mode) {
    this.state = 'watch';
    this.menus.p.classList.remove('on'); this.menus.t.classList.remove('on');
    this.menus.w.classList.add('on');
    this.hud.show(false); this.oldHud(true);
    this.ctl.locked = false; this.ctl.mode = 'orbit';
    this.ctl.setMode(mode);
    this.sfx.loop(-1, 0, 0, 0, 0);
  }

  // -------------------------------------------------------------- input --
  listen() {
    const dom = this.V.renderer.domElement;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (this.state === 'trailer') { e.stopImmediatePropagation(); e.preventDefault(); if (k === 'escape' || k === 'enter' || k === ' ') this.trailer.stop(); return; }
      if (this.state === 'title') { if (k === 'enter' || k === ' ') { e.preventDefault(); this.start(); } return; }
      if (this.state === 'watch') { if (k === 'enter' || k === 'escape') { e.stopImmediatePropagation(); this.started ? this.resume() : this.backToTitle(); } return; }
      if (this.state === 'map') { e.stopImmediatePropagation(); e.preventDefault(); if (k === 'escape' || k === 'm') this.closeMap(); else if (!e.repeat) this.mapUI.key(k); return; }
      if (this.state === 'pause') { if (k === 'escape' || k === 'p' || k === 'enter') { e.stopImmediatePropagation(); this.resume(); } else if (k === 'm') { e.stopImmediatePropagation(); this.openMap(); } return; }
      if (this.state !== 'play') return;
      if (k === 'escape' || k === 'p') { this.pause(); e.stopImmediatePropagation(); return; }
      e.stopImmediatePropagation();
      if (k === 'm') { if (!e.repeat) this.openMap(); return; }
      if (k === 'v') { if (!e.repeat) this.toggleSound(); return; }
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
      if (!e.repeat && (k === 'f' || k === 'enter')) this.toggleCar();
      if (!e.repeat && k === 'r') this.flipCar();
      if (!e.repeat && k === 'c') { this.camZoom = ((this.camZoom || 0) + 1) % 3; this.hud.toast(t('cam.' + this.camZoom)); }
      if (!e.repeat && this.mode === 'free') this.freeKey(k);
      if (!e.repeat && k === 'h') this.horn();
      this.keys.add(k);
    }, true);
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()), true);
    window.addEventListener('blur', () => { this.keys.clear(); this.lmb = this.rmb = false; });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('mousedown', (e) => {
      if (this.state !== 'play') return;
      if (e.button === 0) { this.lmb = true; this.clickQ = true; }
      if (e.button === 2) this.rmb = true;
      this.drag = true; this.lx = e.clientX; this.ly = e.clientY;
      if (!document.pointerLockElement && dom.requestPointerLock) { try { const r = dom.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (_) { /* no lock */ } }
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.lmb = false; if (e.button === 2) this.rmb = false; this.drag = false; });
    window.addEventListener('mousemove', (e) => {
      if (this.state !== 'play') return;
      const locked = document.pointerLockElement === dom;
      if (!locked && !this.drag) return;
      const dx = locked ? e.movementX : e.clientX - this.lx, dy = locked ? e.movementY : e.clientY - this.ly;
      this.lx = e.clientX; this.ly = e.clientY;
      this.mdx += clamp(dx, -200, 200); this.mdy += clamp(dy, -200, 200); this.mouseT = 0;
    });
  }
  backToTitle() { this.renderMenus(); this.state = 'title'; this.menus.w.classList.remove('on'); this.menus.t.classList.add('on'); this.oldHud(false); this.ctl.locked = false; this.ctl.setMode('tour'); }
  key(...ks) { for (const k of ks) if (this.keys.has(k)) return true; return false; }

  // -------------------------------------------------------- player setup --
  spawnAt(x, z, h) {
    const p = this.player;
    // pick a spot and facing where no tree or lamp sits right behind the camera
    const W = this.world;
    let best = null;
    for (let k = 0; k < 12 && !best; k++) {
      const ox = x + Math.cos(h || 0) * 0 + Math.sin(h || 0) * (k >> 1) * 3 * (k & 1 ? -1 : 1), oz = z + Math.cos(h || 0) * (k >> 1) * 3 * (k & 1 ? -1 : 1);
      if (W.blocked(ox, oz, 0.15, 0.6, 0.4)) continue;
      for (const hh of [h || 0, (h || 0) + Math.PI]) {
        let clear = true;
        for (let d = 1; d <= 5; d += 0.5) if (W.circleHit(ox - Math.sin(hh) * d, oz - Math.cos(hh) * d, 1.3)) { clear = false; break; }
        if (clear) { best = [ox, oz, hh]; break; }
      }
    }
    if (best) { x = best[0]; z = best[1]; h = best[2]; }
    p.x = x; p.z = z; p.y = this.world.surface(x, z, 0); p.vx = p.vz = p.vy = 0; p.h = h || 0; p.hp = 100; p.dead = false; p.downT = 0; p.cuffT = 0; p.bustK = 0; p.car = null;
    this.yaw = p.h; this.pitch = 0.18;
    this.fig.visible = true;
  }
  addMoney(n, why) { this.money = Math.max(0, this.money + n); if (n > 0) { this.sfx.cash(); if (why) this.hud.toast(t('money.plus', fmtMoney(n), why), '#b8f5a0'); } }
  clearance(x, z) { return this.ctl.clearance(x, z); }

  // nearest enterable vehicle (distance to its box)
  nearCar(maxD = 2.6) {
    const p = this.player; let best = null, bd = maxD;
    for (const v of this.traffic.vehicles) {
      if (!v.active || v.wreck || v.burn > 0) continue;
      const dx = p.x - v.x, dz = p.z - v.z; if (Math.abs(dx) > 10 || Math.abs(dz) > 10) continue;
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      const lz = dx * s + dz * c, lx = dx * c - dz * s;
      const ox = Math.max(0, Math.abs(lx) - v.wid / 2), oz = Math.max(0, Math.abs(lz) - v.len / 2);
      const d = Math.hypot(ox, oz);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  flipCar() {
    const v = this.player.car; if (!v) return;
    if (v.speed > 4 && !v.air) return;
    const e = this.world.nearestEdge(v.x, v.z);
    if (this.world.blocked(v.x, v.z, v.y, 0.75, 1) && e) { v.x = e.axis === 'x' ? e.x0 : v.x; v.z = e.axis === 'x' ? v.z : e.z0; }
    v.y = this.world.surface(v.x, v.z, 0); if (v.y > 1e5) v.y = 0;
    v.vx = v.vz = 0; v.av = 0; v.roll = 0; v.pitch = 0; v.air = false; v.vy = 0; v.gPrev = undefined;
    this.hud.toast(t('car.reset'));
  }
  toggleCar() {
    const p = this.player;
    if (p.dead || p.downT > 0 || p.cuffT > 0 || this.entering) return;
    if (p.car) return this.exitCar();
    const v = this.nearCar(); if (!v) return;
    // walk to the door and open it (the car stops: the driver is being pulled out)
    v.wasAI = !v.ctrl;
    if (!v.ctrl) { this.traffic.claim(v, 'phys'); initPhys(v); }
    if (v.ctrl !== 'cop') { v.vx *= 0.2; v.vz *= 0.2; v.speed *= 0.2; }
    this.entering = { v, t: 0.55 };
  }
  finishEnter(v) {
    const p = this.player;
    if (!v.active || v.wreck) return;
    const wasAI = !!v.wasAI, wasCop = v.type === 'police' && (v.ctrl === 'cop' || v.wasAI); v.wasAI = false;
    if (v.ctrl === 'cop' && v.copUnit) { const u = v.copUnit; this.police.units.splice(this.police.units.indexOf(u), 1); if (u.off) { u.off.unit = null; u.off.leave = true; } v.copUnit = null; }
    this.traffic.claim(v, 'player');
    if (wasAI || v.ctrl === 'player') initPhys(v);
    if (!v.spec) initPhys(v);
    v.siren = false;
    p.car = v; this.fig.visible = false; this.enterT = this.time; this.chaseYaw = v.heading; this.lookYaw = 0;
    if (this.mode === 'free') v.invuln = true;
    this.sfx.door();
    const name = capName(SPECS[v.type] ? v.type : 'sedan');
    if (wasAI) {
      // the driver bails out and runs
      const w = this.people.list.find(q => !q.active);
      if (w) { w.active = true; w.zone = null; w.x = v.x - Math.cos(v.heading) * 1.6; w.z = v.z + Math.sin(v.heading) * 1.6; w.y = v.y + 0.05; w.mode = 'flee'; w.fleeT = 8; w.heading = v.heading + Math.PI / 2; }
      this.people.scare(v.x, v.z, 18, 5);
      if (this.mode !== 'free' && !(this.mission.idx === 0 && !this.police.rookieDone)) this.police.crime(wasCop ? 'cop' : 'jack', v.x, v.z);
      this.hud.toast(t('car.stole', name));
    }
    this.mission.onEnterCar(v);
  }
  exitCar() {
    const p = this.player, v = p.car;
    const s = Math.sin(v.heading), c = Math.cos(v.heading);
    let ok = false;
    for (const side of [1, -1]) {
      const x = v.x + c * (v.wid / 2 + 0.7) * side, z = v.z - s * (v.wid / 2 + 0.7) * side;
      if (!this.world.blocked(x, z, v.y, 0.6, 0.3)) { p.x = x; p.z = z; ok = true; break; }
    }
    if (!ok) { this.hud.toast(t('car.noRoom')); return; }
    p.y = this.world.surface(p.x, p.z, v.y); p.vx = v.vx * 0.5; p.vz = v.vz * 0.5; p.vy = 0; p.h = v.heading;
    if (v.speed > 12) { p.downT = 1.2; p.hp -= Math.min(30, v.speed); }
    v.ctrl = 'phys'; p.car = null; this.fig.visible = true;
    this.exitAnim = 0.45; this.yaw = v.heading;
    this.sfx.door();
  }
  horn() { const p = this.player; if (!p.car) return; this.sfx.tone([392, 466], 0.35, 0.12, 'square', 0); const v = p.car; this.people.scare(v.x + Math.sin(v.heading) * 10, v.z + Math.cos(v.heading) * 10, 9, 2); }

  // ------------------------------------------------------------- update --
  update(rawDt) {
    if (this.state === 'title' || this.state === 'watch') { this.fx.update(rawDt); this.speedLines(0); this.props.update(rawDt, []); this.culler.update(this.camera, 0); this.people.cullR = 0; return; }
    if (this.state !== 'play') return;
    const dt = rawDt * this.timeScale;
    this.time += dt;
    const p = this.player;
    this.sfx.init();
    // fixed-ish sub-steps keep physics stable when frames are slow
    const n = Math.min(4, Math.ceil(dt / 0.034)), h = dt / n;
    for (let i = 0; i < n; i++) {
      if (p.car) this.driveUpdate(h); else this.footUpdate(h);
      this.dynamicCars(h);
      this.police.update(h);
    }
    if (this.mode === 'story') this.mission.update(dt); else this.freeHud();
    const dyn = []; for (const v of this.traffic.vehicles) if (v.active && v.ctrl) dyn.push(v);
    this.props.update(dt, dyn);
    this.crowd.update(rawDt);
    this.culler.update(this.camera, this.quality >= 2 ? 420 : 300);
    this.people.cullR = this.quality >= 2 ? 260 : 180;
    this.tutorial(dt);
    this.deathCheck(dt);
    this.updateCamera(rawDt);
    this.fx.update(dt); this.beacons.update(dt);
    this.fx.setScale(window.innerHeight);
    this.hudUpdate(rawDt);
    this.audioUpdate();
    // health regenerates slowly out of trouble
    if (!p.dead && this.police.stars === 0 && p.hp < 100) { this.hpRegenT += dt; if (this.hpRegenT > 4) p.hp = Math.min(100, p.hp + dt * 2); } else this.hpRegenT = 0;
  }

  // ------------------------------------------------------------- on foot --
  footUpdate(dt) {
    const p = this.player, W = this.world;
    if (this.entering) {
      const E = this.entering, v = E.v; E.t -= dt;
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      // driver's door (left side, a bit forward of centre)
      const dx = v.x + c * (v.wid / 2 + 0.45) + s * 0.4, dz = v.z - s * (v.wid / 2 + 0.45) + c * 0.4;
      const k = Math.min(1, dt * 9);
      if (!W.blocked(dx, dz, p.y, 0.6, 0.1)) { p.x += (dx - p.x) * k; p.z += (dz - p.z) * k; }
      p.h += wrap(v.heading - Math.PI / 2 - p.h) * k; p.speed = 0;
      this.fig.position.set(p.x, p.y, p.z); this.fig.rotation.y = p.h;
      animateFigure(this.fig, 0, dt, { interact: true });
      if (Math.hypot(dx - p.x, dz - p.z) > 6 || !v.active || v.wreck) { this.entering = null; return; }   // it drove off
      if (E.t <= 0) { this.entering = null; this.finishEnter(v); }
      return;
    }
    if (this.exitAnim > 0) this.exitAnim -= dt;
    const mx = (this.key('d', 'arrowright') ? 1 : 0) - (this.key('a', 'arrowleft') ? 1 : 0);
    const mz = (this.key('w', 'arrowup') ? 1 : 0) - (this.key('s', 'arrowdown') ? 1 : 0);
    const fwx = Math.sin(this.yaw), fwz = Math.cos(this.yaw), rx = -fwz, rz = fwx;
    let wx = fwx * mz + rx * mx, wz = fwz * mz + rz * mx; const wl = Math.hypot(wx, wz);
    p.aim = this.rmb && !p.dead ? Math.min(1, p.aim + dt * 6) : Math.max(0, p.aim - dt * 6);
    const can = !p.dead && p.downT <= 0 && p.cuffT <= 0 && !(this.exitAnim > 0.15);
    const run = this.key('shift') && p.aim < 0.5;
    const sp = !can ? 0 : p.aim > 0.5 ? 2.6 : run ? 8.2 : 4.2;
    let tvx = 0, tvz = 0;
    if (wl > 0 && can) { wx /= wl; wz /= wl; tvx = wx * sp; tvz = wz * sp; }
    const acc = p.air ? 4 : 22;
    p.vx += (tvx - p.vx) * Math.min(1, dt * acc * 0.5); p.vz += (tvz - p.vz) * Math.min(1, dt * acc * 0.5);
    if (p.downT > 0) { p.vx *= Math.exp(-dt * 3); p.vz *= Math.exp(-dt * 3); }
    // face movement, or the camera while aiming
    if (p.aim > 0.3) p.h = this.yaw;
    else if (wl > 0 && can) p.h += wrap(Math.atan2(wx, wz) - p.h) * Math.min(1, dt * 12);
    // jump + gravity
    if (can && this.key(' ') && !p.air) { p.vy = 5.4; p.air = true; }
    const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
    if (!W.blocked(nx, p.z, p.y, p.air ? 1.2 : 0.55, 0.3)) p.x = nx; else p.vx = 0;
    if (!W.blocked(p.x, nz, p.y, p.air ? 1.2 : 0.55, 0.3)) p.z = nz; else p.vz = 0;
    let g = W.surface(p.x, p.z, p.y); if (g > 1e5) g = p.y;
    p.vy -= 20 * dt; p.y += p.vy * dt;
    if (p.y <= g) { if (p.air && p.vy < -14) p.hp -= (-p.vy - 14) * 4; p.y = g; p.vy = 0; p.air = false; }
    else if (p.y > g + 0.25) p.air = true;
    p.speed = Math.hypot(p.vx, p.vz);
    if (p.downT > 0) p.downT -= dt;
    // cars push the player out, fast ones knock them down
    this.traffic.hash.query(p.x, p.z, 8, (v) => {
      if (v.kind !== 'car' || !v.active) return;
      const dx = p.x - v.x, dz = p.z - v.z, s = Math.sin(v.heading), c = Math.cos(v.heading);
      const lz = dx * s + dz * c, lx = dx * c - dz * s;
      const ex = v.wid / 2 + 0.32 - Math.abs(lx), ez = v.len / 2 + 0.32 - Math.abs(lz);
      if (ex <= 0 || ez <= 0 || p.y > v.y + 1.8) return;
      const vs = v.speed || 0;
      if (ex < ez) { const k = Math.sign(lx) * ex; p.x += c * k; p.z -= s * k; } else { const k = Math.sign(lz) * ez; p.x += s * k; p.z += c * k; }
      if (vs > 4.5 && p.downT <= 0 && !p.dead) {
        const vvx = v.vx !== undefined ? v.vx : Math.sin(v.heading) * vs, vvz = v.vz !== undefined ? v.vz : Math.cos(v.heading) * vs;
        p.downT = 1.8; p.hp -= Math.min(45, vs * 1.6); p.vx = vvx * 0.8; p.vz = vvz * 0.8; p.vy = 3 + vs * 0.1; p.air = true;
        this.sfx.crash(0.4); this.shake = 0.4;
      }
    });
    // punching / shooting
    if (p.punchT > 0) p.punchT -= dt;
    p.shootT -= dt;
    if (this.clickQ && can) {
      if (p.aim > 0.5) { if (p.shootT <= 0) this.shoot(); }
      else if (p.punchT <= 0) { p.punchT = 0.38; this.punchDone = false; }
    }
    this.clickQ = false;
    if (p.punchT > 0 && p.punchT < 0.24 && !this.punchDone) { this.punchDone = true; this.punchHit(); }
    // hint for cars
    const near = can ? this.nearCar() : null;
    this.hud.hint(near ? t('car.hint', '<kbd>F</kbd>', t(near.ctrl ? 'car.getIn' : 'car.steal'), carName(SPECS[near.type] ? near.type : 'sedan').toLowerCase()) : '');
    // figure
    this.fig.position.set(p.x, p.y, p.z); this.fig.rotation.y = p.h; this.fig.visible = true;
    this.shotFlag = Math.max(0, (this.shotFlag || 0) - dt);
    animateFigure(this.fig, p.speed, dt, { interact: this.exitAnim > 0, shot: this.shotFlag > 0, punch: p.punchT > 0 ? 1 - p.punchT / 0.38 : 0, fall: p.dead && !(p.cuffT > 0) ? 1 : p.downT > 0 ? Math.min(1, p.downT * 1.5) : 0, aim: p.aim, air: p.air, hands: p.cuffT > 0 });
  }
  punchHit() {
    const p = this.player, fx = Math.sin(p.h), fz = Math.cos(p.h);
    const cx = p.x + fx * 0.9, cz = p.z + fz * 0.9;
    let hit = false;
    for (const w of this.people.list) {
      if (!w.active || w.mode === 'down' || w.mode === 'knock') continue;
      if (Math.abs(w.x - cx) > 1.2 || Math.abs(w.z - cz) > 1.2) continue;
      if (Math.hypot(w.x - cx, w.z - cz) < 1.0) { this.people.knock(w, fx * 4, fz * 4, 2.5); hit = true; this.people.scare(w.x, w.z, 22, 6); this.police.crime('assault', w.x, w.z); break; }
    }
    for (const o of this.police.officers) if (!o.inCar && o.down <= 0 && Math.hypot(o.x - cx, o.z - cz) < 1.1) { o.down = 3.5; hit = true; this.police.crime('cop', o.x, o.z); }
    if (hit) { this.sfx.punch(); this.shake = 0.15; }
  }
  shoot() {
    const p = this.player, cam = this.camera;
    p.shootT = 0.32; this.shotFlag = 0.2;
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const o = cam.position.clone();
    // nearest hit along the ray: people, officers, cars, buildings
    let best = 70, hitFn = null;
    const tryS = (x, y, z, r, fn) => {
      const lx = x - o.x, ly = y - o.y, lz = z - o.z, t = lx * dir.x + ly * dir.y + lz * dir.z;
      if (t < 0 || t > best) return;
      const d2 = lx * lx + ly * ly + lz * lz - t * t;
      if (d2 < r * r) { best = t; hitFn = fn; }
    };
    for (const w of this.people.list) { if (!w.active || w.mode === 'down' || w.mode === 'knock') continue; if (Math.abs(w.x - p.x) > 70 || Math.abs(w.z - p.z) > 70) continue; tryS(w.x, (w.y || 0.15) + 1.1, w.z, 0.45, () => { this.people.knock(w, dir.x * 3, dir.z * 3, 1.5); this.police.crime('shoot', w.x, w.z); }); }
    for (const of of this.police.officers) { if (of.inCar || of.down > 0) continue; tryS(of.x, of.y + 1.1, of.z, 0.5, () => { of.down = 6; this.police.crime('cop', of.x, of.z); }); }
    this.traffic.hash.query(p.x + dir.x * 35, p.z + dir.z * 35, 40, (v) => { if (v.kind !== 'car' || v === p.car) return; tryS(v.x, v.y + 0.9, v.z, v.wid * 0.7, () => { this.damageCar(v, 9, true); this.fx.sparks(v.x, v.y + 1, v.z, 5); if (v.type === 'police') this.police.crime('cop', v.x, v.z); else if (!v.ctrl) { this.traffic.claim(v, 'phys'); initPhys(v); } }); });
    // buildings stop the bullet
    for (let t = 2; t < best; t += 2) { const x = o.x + dir.x * t, z = o.z + dir.z * t, y = o.y + dir.y * t; if (this.city.cellAt(x, z) === T.BUILDING || y < this.world.surface(x, z, y) - 0.2) { best = t; hitFn = null; break; } }
    const gx = p.x + Math.sin(p.h) * 0.6 - Math.cos(p.h) * 0.3, gz = p.z + Math.cos(p.h) * 0.6 + Math.sin(p.h) * 0.3;
    this.fx.tracer(gx, p.y + 1.4, gz, o.x + dir.x * best, o.y + dir.y * best, o.z + dir.z * best);
    if (hitFn) hitFn(); else this.fx.sparks(o.x + dir.x * best, o.y + dir.y * best, o.z + dir.z * best, 4);
    this.sfx.shot(); this.shake = 0.12;
    this.people.scare(p.x, p.z, 45, 8);
    if (!hitFn) this.police.crime('shoot', p.x, p.z);
  }

  // ------------------------------------------------------------- driving --
  driveUpdate(dt) {
    const p = this.player, v = p.car;
    const thr = (this.key('w', 'arrowup') ? 1 : 0) - (this.key('s', 'arrowdown') ? 1 : 0);
    const steer = (this.key('a', 'arrowleft') ? 1 : 0) - (this.key('d', 'arrowright') ? 1 : 0);
    this.steerS = (this.steerS || 0) + (steer - (this.steerS || 0)) * Math.min(1, dt * 7);
    const hand = this.key(' ');
    const want = this.key('shift') && thr > 0 && this.nitro > 0.02;
    if (want && !this.boosting) { this.sfx.burst(0.5, 900, 0.35, 'bandpass', 0.7); this.sfx.burst(0.35, 160, 0.3); }
    this.boosting = want;
    if (want) this.nitro = Math.max(0, this.nitro - dt * (this.mode === 'free' ? 0.12 : 0.25));
    else this.nitro = Math.min(1, this.nitro + dt * ((v.drift || 0) > 0.3 ? 0.16 : 0.05) + (v.air ? dt * 0.1 : 0));
    const n = Math.max(1, Math.ceil(dt / 0.017));
    let imp = 0;
    const inp = { thr: p.dead ? 0 : thr, steer: this.steerS, hand, boost: want, lowG: this.lowG };
    for (let i = 0; i < n; i++) imp = Math.max(imp, stepCar(v, inp, dt / n, this.world));
    if (imp > 5) this.carImpact(v, imp);
    if (v.landed > 5) { this.shake = Math.max(this.shake, Math.min(0.6, v.landed / 25)); this.sfx.crash(Math.min(0.5, v.landed / 30)); this.fx.sparks(v.x, v.y + 0.2, v.z, Math.min(14, v.landed | 0)); for (let i = 0; i < 6; i++) this.fx.dust(v.x + (Math.random() - 0.5) * 3, v.y, v.z + (Math.random() - 0.5) * 3); }
    if (v.air) v.lastAir = v.airT;
    else if (v.lastAir > 0) { if (v.lastAir > 1.0) this.hud.toast(t('car.air', v.lastAir.toFixed(1).replace('.', getLang() === 'ru' ? ',' : '.')), '#6be3c8'); v.lastAir = 0; }
    if (want && Math.random() < 0.7) { const s = Math.sin(v.heading), c = Math.cos(v.heading); this.fx.fire.add(v.x - s * v.len * 0.5, v.y + 0.45, v.z - c * v.len * 0.5, -v.vx * 0.2 - s * 4, 0.3, -v.vz * 0.2 - c * 4, 0.25, 0.5, 0.15, 0.5, 0.7, 1, 0.9, 1, 0); }
    // tyre marks + smoke when sliding
    if (v.skid > 0.3 && v.speed > 4) {
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      for (const side of [-1, 1]) { const x = v.x - s * v.len * 0.32 + c * side * (v.wid / 2 - 0.25), z = v.z - c * v.len * 0.32 - s * side * (v.wid / 2 - 0.25); this.fx.skid(x, v.y, z, v.heading, Math.max(0.4, v.speed * dt * 1.1)); if (Math.random() < 0.3) this.fx.dust(x, v.y, z); }
    }
    p.x = v.x; p.y = v.y; p.z = v.z; p.vx = v.vx; p.vz = v.vz; p.h = v.heading; p.speed = v.speed;
    this.engine = { rpm: Math.min(1, Math.abs(v.lastVF || 0) / v.spec.top), thr: Math.abs(thr), squeal: v.skid };
    this.hud.hint(v.speed < 2 && this.time - (this.enterT || 0) < 0 ? '' : '');
    // bust check: stopped next to the police
    // busted only when really boxed in: stopped next to a cop for a while,
    // never in the first seconds after getting in, and slower on the first chase
    if (this.police.stars > 0 && v.speed < 1.2 && this.time - (this.enterT || 0) > 6) {
      let close = false;
      for (const u of this.police.units) if (Math.hypot(u.v.x - v.x, u.v.z - v.z) < 6.5) close = true;
      for (const o of this.police.officers) if (!o.inCar && o.down <= 0 && Math.hypot(o.x - v.x, o.z - v.z) < 3.5) close = true;
      p.bustK = close ? p.bustK + dt / (this.police.rookie ? 5 : 3.4) : Math.max(0, p.bustK - dt);
    } else p.bustK = Math.max(0, p.bustK - dt * 2);
    if (p.bustK >= 1) this.busted();
  }
  damageCar(v, d, byPlayer) {
    if (v.hp === undefined || v.hp === null) v.hp = (SPECS[v.type] || SPECS.sedan).hp;
    if (v.invuln) d *= this.mode === 'free' && v === this.player.car ? 0 : 0.15;
    const before = v.hp; v.hp -= d;
    const sp = (SPECS[v.type] || SPECS.sedan).hp;
    this.traffic.tint(v, 0.35 + 0.65 * Math.max(0, v.hp) / sp);
    if (before > 0 && v.hp <= 0) {
      if (v.noExplode) { v.hp = 0; v.burn = 0; }
      else { v.burn = 5.5; if (v === this.player.car) this.hud.toast(t('car.fire'), '#ff5a3c'); }
      if (v.type === 'police' && byPlayer) this.police.crime('killcop', v.x, v.z);
      this.mission.onCarDestroyed(v);
    }
  }
  carImpact(v, imp) {
    const mine = v === this.player.car;
    this.damageCar(v, Math.max(0, imp - 7) * (mine ? 1.5 : 0.5) / Math.sqrt(v.spec ? v.spec.mass : 1.4), mine);
    if (mine) { this.sfx.crash(Math.min(1, imp / 25)); this.shake = Math.min(0.8, imp / 30); }
    this.fx.sparks(v.x + Math.sin(v.heading) * v.len / 2, v.y + 0.6, v.z + Math.cos(v.heading) * v.len / 2, Math.min(20, imp | 0));
    if (imp > 14) { this.props.debris(v.x + Math.sin(v.heading) * v.len / 2, v.y, v.z + Math.cos(v.heading) * v.len / 2, -v.vx, -v.vz, imp > 24 ? 3 : 1); for (let i = 0; i < 5; i++) this.fx.dust(v.x + Math.sin(v.heading) * v.len / 2, v.y + 0.4, v.z + Math.cos(v.heading) * v.len / 2); }
  }

  // every vehicle the game drives: player, police, knocked-about and wrecked cars
  dynamicCars(dt) {
    const tr = this.traffic, p = this.player;
    const dyn = [];
    for (const v of tr.vehicles) if (v.active && v.ctrl) dyn.push(v);
    for (const v of dyn) {
      if (!v.spec) initPhys(v);
      if ((v.ctrl === 'phys' || v.ctrl === 'wreck') && (v.speed > 0.05 || Math.abs(v.av) > 0.01)) stepCar(v, { thr: 0, steer: 0, hand: true }, dt, this.world);
      // burning wrecks blow up
      if (v.burn > 0) {
        v.burn -= dt;
        this.fx.carSmoke(v.x + Math.sin(v.heading) * v.len * 0.3, v.y + 1.2, v.z + Math.cos(v.heading) * v.len * 0.3, 0, dt);
        if (v.burn <= 0) this.explode(v);
      } else if (v.hp !== null && v.hp !== undefined && v.hp < 45 && !v.wreck) this.fx.carSmoke(v.x + Math.sin(v.heading) * v.len * 0.38, v.y + 1.1, v.z + Math.cos(v.heading) * v.len * 0.38, v.hp, dt);
      if (v.wreck && Math.random() < dt * 3) this.fx.smoke.add(v.x, v.y + 1.4, v.z, 0, 1.5, 0, 3, 0.8, 3.5, 0.08, 0.08, 0.08, 0.5);
    }
    // car vs car
    for (const a of dyn) {
      if (a.speed < 0.3 && a.ctrl !== 'player' && a.ctrl !== 'cop') continue;
      tr.hash.query(a.x, a.z, 9, (b) => {
        if (b === a || b.kind !== 'car' || !b.active) return;
        if (b.ctrl && b.vid < a.vid && (b.speed >= 0.3 || b.ctrl === 'player' || b.ctrl === 'cop')) return;
        if (Math.abs(b.x - a.x) > 8 || Math.abs(b.z - a.z) > 8) return;
        if (!b.ctrl) {
          // a traffic car: test first, then knock it out of its lane
          if (!overlap(a, b)) return;
          tr.claim(b, 'phys'); initPhys(b);
        }
        const j = collideCars(a, b, true, true);
        if (j > 0.5) this.carHit(a, b, j);
      });
      // people in the way
      if (a.speed > 2.5) for (const w of this.people.list) {
        if (!w.active || w.mode === 'knock' || w.mode === 'down') continue;
        const dx = w.x - a.x, dz = w.z - a.z; if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
        const s = Math.sin(a.heading), c = Math.cos(a.heading), lz = dx * s + dz * c, lx = dx * c - dz * s;
        if (Math.abs(lz) < a.len / 2 + 0.35 && Math.abs(lx) < a.wid / 2 + 0.35) {
          this.people.knock(w, a.vx * 0.85 + (Math.random() - 0.5) * 3, a.vz * 0.85 + (Math.random() - 0.5) * 3, 2.5 + a.speed * 0.15);
          this.people.scare(w.x, w.z, 25, 6);
          if (a === p.car) { this.police.crime('hitped', w.x, w.z); this.sfx.punch(); this.shake = 0.12; }
          a.vx *= 0.96; a.vz *= 0.96;
        }
      }
    }
    // release parked/wrecked cars that are far away and unseen
    this.relT = (this.relT || 0) - dt;
    if (this.relT <= 0) {
      this.relT = 0.5;
      let n = 0;
      for (const v of dyn) {
        if (v.ctrl !== 'phys' && v.ctrl !== 'wreck') continue;
        n++;
        if (v.missionKeep) continue;
        const d = Math.hypot(v.x - p.x, v.z - p.z);
        if ((d > 230 && !tr.isVisible(v.x, 1, v.z, 6)) || d > 500 || n > 40) tr.release(v);
      }
    }
  }
  carHit(a, b, j) {
    const p = this.player, mine = a === p.car || b === p.car;
    const ma = a.spec.mass, mb = b.spec.mass;
    const ka = a === p.car ? 0.8 : 1.3, kb = b === p.car ? 0.8 : 1.3;
    this.damageCar(a, Math.max(0, j - 5) * ka * Math.sqrt(mb / ma), mine && b !== p.car);
    this.damageCar(b, Math.max(0, j - 5) * kb * Math.sqrt(ma / mb), mine && a !== p.car);
    if (j > 3) this.fx.sparks((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.7, (a.z + b.z) / 2, Math.min(18, j | 0));
    if (j > 13 && mine) { this.props.debris((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, (a.vx + b.vx) / 2, (a.vz + b.vz) / 2, j > 22 ? 3 : 1); for (let i = 0; i < 6; i++) this.fx.dust((a.x + b.x) / 2 + (Math.random() - 0.5) * 2, (a.y + b.y) / 2 + 0.3, (a.z + b.z) / 2 + (Math.random() - 0.5) * 2); }
    if (mine) {
      this.sfx.crash(Math.min(1, j / 20)); this.shake = Math.min(0.7, j / 25);
      const other = a === p.car ? b : a;
      if (j > 4 && other.type === 'police' && p.car.speed > other.speed + 2) this.police.crime('copcar', other.x, other.z);
      else if (j > 9 && this.police.copSees(p.x, p.z)) this.police.crime('wreck', p.x, p.z);
    } else if (j > 6 && (a.ctrl === 'cop' || b.ctrl === 'cop')) {
      const d = Math.hypot(a.x - this.player.x, a.z - this.player.z);
      if (d < 80) this.sfx.crash(Math.min(0.6, j / 30) * (1 - d / 80));
    }
  }
  explode(v) {
    const p = this.player;
    v.burn = 0; v.wreck = true; v.hp = 0; v.ctrl = 'wreck'; v.siren = false; v.vy = 6;
    this.traffic.tint(v, 0.12);
    this.fx.explosion(v.x, v.y, v.z); this.props.debris(v.x, v.y + 0.5, v.z, 0, 0, 5);
    const d = Math.hypot(p.x - v.x, p.z - v.z);
    this.sfx.boom(); this.shake = Math.max(this.shake, Math.max(0, 1.2 - d / 60));
    if (p.car === v) { p.hp = 0; this.exitCarForce(); }
    else if (d < 9 && !p.car) { p.hp -= (9 - d) * 12; p.downT = 2; p.vx = (p.x - v.x) / Math.max(d, 1) * 9; p.vz = (p.z - v.z) / Math.max(d, 1) * 9; p.vy = 5; p.air = true; }
    for (const w of this.people.list) { if (!w.active) continue; const dx = w.x - v.x, dz = w.z - v.z, e = Math.hypot(dx, dz); if (e < 9 && w.mode !== 'down') this.people.knock(w, dx / (e || 1) * 8, dz / (e || 1) * 8, 6); }
    this.people.scare(v.x, v.z, 50, 9);
    this.traffic.hash.query(v.x, v.z, 10, (o) => { if (o !== v && o.kind === 'car' && o.active) { if (!o.ctrl) { this.traffic.claim(o, 'phys'); initPhys(o); } const dx = o.x - v.x, dz = o.z - v.z, e = Math.hypot(dx, dz) || 1; if (e < 10) { o.vx += dx / e * (10 - e) * 1.6; o.vz += dz / e * (10 - e) * 1.6; this.damageCar(o, (10 - e) * 9, false); } } });
    for (const o of this.police.officers) if (!o.inCar && Math.hypot(o.x - v.x, o.z - v.z) < 9) o.down = 6;
  }
  exitCarForce() {
    const p = this.player, v = p.car; if (!v) return;
    p.car = null; p.x = v.x - Math.cos(v.heading) * (v.wid / 2 + 0.8); p.z = v.z + Math.sin(v.heading) * (v.wid / 2 + 0.8);
    if (this.world.blocked(p.x, p.z, v.y, 0.6, 0.3)) { p.x = v.x + Math.cos(v.heading) * (v.wid / 2 + 0.8); p.z = v.z - Math.sin(v.heading) * (v.wid / 2 + 0.8); }
    p.y = v.y; this.fig.visible = true;
  }

  // ------------------------------------------------------ death & arrest --
  deathCheck(dt) {
    const p = this.player;
    if (p.dead) {
      this.deadT -= dt / Math.max(0.05, this.timeScale);
      if (this.deadT < 2.2 && !this.faded) { this.faded = true; this.hud.fade(true); }
      if (this.deadT <= 0) this.respawn();
      return;
    }
    if (p.hp <= 0) {
      p.dead = true; p.hp = 0; this.deadT = 4.2; this.faded = false; this.timeScale = 0.45;
      if (p.car) { const v = p.car; this.exitCarForce(); v.ctrl = 'phys'; }
      this.hud.banner(t('dead.big'), t('dead.sub'), 4, '#ff6a5a');
      this.sfx.fail(); this.respawnAt = 'hospital';
      this.mission.fail(t('dead.why'));
    }
  }
  busted() {
    const p = this.player;
    if (p.dead) return;
    p.dead = true; p.cuffT = 4; this.deadT = 4.2; this.faded = false; this.timeScale = 0.6; p.bustK = 0;
    if (p.car) { const v = p.car; this.exitCarForce(); v.ctrl = 'phys'; v.vx = v.vz = 0; }
    this.hud.banner(t('bust.big'), t('bust.sub'), 4, '#7fb2ff');
    this.sfx.fail(); this.respawnAt = 'precinct';
    this.mission.fail(t('bust.why'));
  }
  respawn() {
    const p = this.player;
    const where = this.respawnAt === 'precinct' ? this.mission.precinct : this.mission.hospital;
    this.addMoney(this.respawnAt === 'precinct' ? -300 : -200);
    this.police.clear(true);
    this.spawnAt(where.x, where.z, where.h);
    this.timeScale = 1; p.cuffT = 0;
    this.tod.step(0.5);
    this.hud.fade(false);
  }

  // ------------------------------------------------------------- camera --
  // ------------------------------------------------------------- camera --
  // In a car: a chase camera that follows on its own. It trails the direction
  // of travel (so it swings out in drifts and leans into turns), pulls back and
  // widens with speed, and any mouse look drifts back behind the car by itself.
  // On foot: a mouse-driven third-person camera that slowly settles behind the
  // hero while walking. Both pull in in front of walls.
  updateCamera(dt) {
    const cam = this.camera, p = this.player, W = this.world;
    this.mouseT += dt;
    const sens = 0.0026;
    const mdx = this.mdx, mdy = this.mdy; this.mdx = 0; this.mdy = 0;
    const tgt = this._tgt || (this._tgt = new THREE.Vector3());
    const zoom = [1, 1.35, 0.8][this.camZoom || 0];
    let dist, fov = 62, lookUp = 0;
    const ease = (r) => 1 - Math.exp(-dt * r);
    if (p.car) {
      const v = p.car;
      this.lookYaw = wrap((this.lookYaw || 0) - mdx * sens);
      this.lookPitch = clamp((this.lookPitch || 0) + mdy * sens * 0.8, -0.25, 0.9);
      if (this.mouseT > 0.7) { const k = ease(this.mouseT > 1.5 ? 3.5 : 1.5); this.lookYaw -= this.lookYaw * k; this.lookPitch -= this.lookPitch * k; }
      const sp = v.speed;
      const vdir = sp > 3 ? Math.atan2(v.vx, v.vz) : v.heading;
      const slip = sp > 3 ? clamp(wrap(vdir - v.heading), -1.3, 1.3) : 0;
      const back = (v.lastVF || 0) < -3 && this.key('s', 'arrowdown');
      let want = back ? v.heading + Math.PI : v.heading + slip * 0.6;
      if (!back) want += clamp(v.av || 0, -2.5, 2.5) * 0.1;      // lean into the turn
      if (this.chaseYaw === undefined || !isFinite(this.chaseYaw)) this.chaseYaw = want;
      this.chaseYaw = wrap(this.chaseYaw + wrap(want - this.chaseYaw) * ease(back ? 2.5 : 4.2 + Math.min(3, sp * 0.05)));
      this.yaw = wrap(this.chaseYaw + this.lookYaw);
      const pitchW = 0.16 + Math.min(0.05, sp * 0.001) + this.lookPitch + (v.air ? 0.08 : 0);
      this.pitch += (pitchW - this.pitch) * ease(6);
      tgt.set(v.x, v.y + 1.35 + (v.T && v.T.big ? 1 : 0), v.z);
      dist = (4.6 + v.len * 0.62 + Math.min(4.5, sp * 0.085)) * zoom;
      fov = 60 + Math.min(16, sp * 0.3) + (this.boosting ? 8 : 0);
      lookUp = 0.4;
      this.speedLines(Math.max(0, (sp - 22) / 30) + (this.boosting ? 0.5 : 0));
    } else {
      this.yaw -= mdx * sens; this.pitch = clamp(this.pitch + mdy * sens * 0.8, -0.45, 1.2);
      // walking without touching the mouse: settle behind the hero
      if (this.mouseT > 1.6 && p.speed > 1.5 && p.aim < 0.3) this.yaw += wrap(p.h - this.yaw) * ease(0.9);
      tgt.set(p.x, p.y + 1.55, p.z);
      dist = (p.aim > 0.3 ? 2.6 : p.dead ? 6 : 4.4) * zoom;
      if (p.aim > 0) { tgt.x += -Math.cos(this.yaw) * 0.55 * p.aim; tgt.z += Math.sin(this.yaw) * 0.55 * p.aim; }
      fov = 62 - p.aim * 10;
      this.speedLines(0);
    }
    // the target trails slightly: speed reads as the car pulling away
    if (!this.camTgt || this.camTgt.distanceTo(tgt) > 25) this.camTgt = tgt.clone();
    else { this.camTgt.x += (tgt.x - this.camTgt.x) * ease(p.car ? 14 : 18); this.camTgt.z += (tgt.z - this.camTgt.z) * ease(p.car ? 14 : 18); this.camTgt.y += (tgt.y - this.camTgt.y) * ease(p.car ? 7 : 14); }
    const T0 = this.camTgt;
    const cp = Math.cos(this.pitch), spp = Math.sin(this.pitch);
    const dx = -Math.sin(this.yaw) * cp, dz = -Math.cos(this.yaw) * cp, dy = spp;
    // pull in when a wall, a tree or the ground is in the way
    let k = dist;
    for (let s = 0.5; s <= dist; s += 0.35) {
      const x = T0.x + dx * s, z = T0.z + dz * s, y = T0.y + dy * s;
      const c = this.city.cellAt(x, z);
      if (c === T.BUILDING || y < Math.max(this.city.terrainHeight(x, z), -1) + 0.3 || (y < 4.5 && W.circleHit(x, z, 0.25))) { k = Math.max(0.9, s - 0.45); break; }
    }
    this.camD = this.camD === undefined ? k : (k < this.camD ? Math.max(k, this.camD - dt * 30) : this.camD + (k - this.camD) * ease(2.5));
    cam.position.set(T0.x + dx * this.camD, T0.y + dy * this.camD, T0.z + dz * this.camD);
    const gy = W.surface(cam.position.x, cam.position.z, cam.position.y);
    if (gy < 1e5 && cam.position.y < gy + 0.45) cam.position.y = gy + 0.45;
    // shake: impacts, landings, and a light rumble at high speed
    const rumble = p.car ? Math.max(0, p.car.speed - 30) * 0.004 + (this.boosting ? 0.03 : 0) : 0;
    if (this.shake > 0 || rumble > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      const s = this.shake * 0.3 + rumble, t = this.time * 37;
      cam.position.x += Math.sin(t * 1.3) * s; cam.position.y += Math.sin(t * 1.7 + 1) * s * 0.7; cam.position.z += Math.cos(t * 1.1) * s;
    }
    cam.lookAt(T0.x - dx * 4, T0.y - dy * 4 + lookUp, T0.z - dz * 4);
    if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * ease(4); cam.updateProjectionMatrix(); }
    if (Math.abs(cam.near - 0.3) > 0.01 || cam.far !== 3200) { cam.near = 0.3; cam.far = 3200; cam.updateProjectionMatrix(); }
    this.ctl.lookTarget.copy(tgt);
    // headlights
    const night = this.tod.lamps01 || 0, H = this.headL;
    if (p.car && night > 0.02) {
      const v = p.car, s = Math.sin(v.heading), c = Math.cos(v.heading);
      H.position.set(v.x + s * (v.len / 2 + 0.2), v.y + 0.85, v.z + c * (v.len / 2 + 0.2));
      H.target.position.set(v.x + s * 24, v.y - 1.5, v.z + c * 24);
      H.intensity = 28 * night;
    } else H.intensity = 0;
  }
  // speed streaks drawn on a 2D overlay (cheap; only while fast)
  speedLines(k) {
    const c = this.speedFx; if (!c) return;
    k = Math.min(1, k);
    this.slK = (this.slK || 0) + (k - (this.slK || 0)) * 0.15;
    if (this.slK < 0.02) { if (c.style.opacity !== '0') { c.style.opacity = '0'; } return; }
    const w = window.innerWidth >> 1, h = window.innerHeight >> 1;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext('2d');
    x.clearRect(0, 0, w, h);
    const n = 26 + (this.slK * 30 | 0), cx = w / 2, cy = h * 0.46;
    x.strokeStyle = 'rgba(255,248,235,0.55)';
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r0 = (0.42 + Math.random() * 0.25) * Math.max(w, h), L = (0.08 + Math.random() * 0.18) * Math.max(w, h) * this.slK;
      x.lineWidth = 0.6 + Math.random() * 1.4;
      x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.7); x.lineTo(cx + Math.cos(a) * (r0 + L), cy + Math.sin(a) * (r0 + L) * 0.7); x.stroke();
    }
    c.style.opacity = String(Math.min(0.75, this.slK));
  }
  tutCard(id, key, dur) {
    let el = document.getElementById('g-tut');
    if (!el) { el = document.createElement('div'); el.id = 'g-tut'; this.hud.root.appendChild(el); }
    this.tutKey = key;
    el.innerHTML = t(key); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(this.tutTO); this.tutTO = setTimeout(() => { el.classList.remove('on'); this.tutKey = null; }, dur * 1000);
  }
  // first-minutes teaching cards (story mode)
  tutorial(dt) {
    if (this.mode !== 'story') return;
    const T = this.tut, p = this.player; T.t += dt;
    const card = (id, key, dur = 8) => { if (!T.shown[id]) { T.shown[id] = true; this.tutCard(id, key, dur); } };
    if (T.t > 5 && !p.car) card('foot', 'tut.foot', 10);
    if (p.car && !T.shown.drive) card('drive', 'tut.drive', 10);
    if (this.police.stars > 0 && !T.shown.cops) card('cops', 'tut.cops', 11);
    if (T.shown.cops && this.police.stars === 0 && !T.shown.free) card('free', 'tut.free', 9);
  }

  // ---------------------------------------------------------------- HUD --
  hudUpdate(dt) {
    const p = this.player, H = this.hud, P = this.police;
    H.tick(dt);
    H.money(this.money);
    H.wanted(P.stars, P.searching, P.escape);
    H.health(p.hp, p.car ? Math.max(0, p.car.hp) / p.car.spec.hp : null);
    H.speed(p.car ? p.car.speed * 3.6 : null, p.car ? capName(SPECS[p.car.type] ? p.car.type : 'sedan') : '');
    if (!this.nitroEl) { this.nitroEl = document.createElement('div'); this.nitroEl.id = 'g-nitro'; this.nitroEl.innerHTML = '<i></i>'; this.nitroEl.title = t('hud.nitro'); H.root.appendChild(this.nitroEl); }
    this.nitroEl.style.display = p.car ? 'block' : 'none';
    if (p.car) { this.nitroEl.firstChild.style.width = (this.nitro * 100).toFixed(0) + '%'; this.nitroEl.style.boxShadow = this.boosting ? '0 0 12px #6fd0ff' : 'none'; }
    H.bust(p.bustK > 0.05 && !p.dead ? p.bustK : 0);
    H.extra(t('hud.sunstones', this.mission.tokensFound, this.mission.tokens.length));
    document.getElementById('g-cross').style.display = p.aim > 0.5 && !p.car ? 'block' : 'none';
    this.hurtV = Math.max(0, (this.hurtV || 0) - dt * 0.8);
    if (this.lastHp !== undefined && p.hp < this.lastHp - 0.5) this.hurtV = Math.min(0.6, this.hurtV + (this.lastHp - p.hp) * 0.03);
    this.lastHp = p.hp;
    H.hurt(this.hurtV + (p.hp < 25 && !p.dead ? 0.2 + 0.1 * Math.sin(this.time * 6) : 0));
    this.mapT = (this.mapT || 0) - dt;
    if (this.mapT <= 0) {
      this.mapT = 1 / 30;
      const blips = this.mapBlips(false);
      this.updateRoutes(false);
      const wl = this.wpRoute ? this.wpRoute.len : this.waypoint ? Math.hypot(this.waypoint.x - p.x, this.waypoint.z - p.z) : 0;
      const G = this.goalPoint(), gl = this.goalRoute ? this.goalRoute.len : G ? Math.hypot(G.x - p.x, G.z - p.z) : 0;
      H.mapInfo((this.waypoint ? `<div class="w">${t('hud.wp')} · ${fmtDist(wl)}</div>` : '') + (G && gl > 30 ? `<div class="g">${t('map.goalDist', fmtDist(gl))}</div>` : '') + `<div class="k">${t('hud.mapHint')}</div>`);
      const R = p.car ? 130 + Math.min(120, p.car.speed * 3) : 110;
      H.drawMap(p.x, p.z, this.yaw, p.h, R, blips, P.stars > 0 && P.searching ? { x: P.last.x, z: P.last.z, r: 60 + P.stars * 20 } : null, [this.goalRoute, this.wpRoute], this.waypoint);
    }
  }
  audioUpdate() {
    const p = this.player, P = this.police;
    let siren = 0;
    for (const u of P.units) { const d = Math.hypot(u.v.x - p.x, u.v.z - p.z); siren = Math.max(siren, 1 - d / 160); }
    const heli = P.heli.on ? Math.max(0, 1 - Math.hypot(P.heli.x - p.x, P.heli.z - p.z) / 250) : 0;
    if (p.car && this.engine) this.sfx.loop(this.engine.rpm, this.engine.thr, this.engine.squeal > 0.3 ? this.engine.squeal : 0, siren, heli);
    else this.sfx.loop(-1, 0, 0, siren, heli);
  }
  copShoots(x, y, z, chance) {
    const p = this.player;
    const hit = Math.random() < chance;
    const tx = p.x + (hit ? 0 : (Math.random() - 0.5) * 4), tz = p.z + (hit ? 0 : (Math.random() - 0.5) * 4);
    this.fx.tracer(x, y, z, tx, p.y + 1.1, tz);
    const d = Math.hypot(p.x - x, p.z - z);
    this.sfx.burst(0.15, 2200, Math.max(0.05, 0.4 - d / 100), 'highpass', 0.5);
    if (hit) { if (p.car) { this.damageCar(p.car, 5, false); if (Math.random() < 0.3) p.hp -= 3; } else p.hp -= 7; }
  }
}

function overlap(a, b) {
  const ah = a.heading, bh = b.heading;
  const A = [Math.sin(ah), Math.cos(ah), -Math.cos(ah), Math.sin(ah)], B = [Math.sin(bh), Math.cos(bh), -Math.cos(bh), Math.sin(bh)];
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const [ux, uz] of [[A[0], A[1]], [A[2], A[3]], [B[0], B[1]], [B[2], B[3]]]) {
    const ra = a.len / 2 * Math.abs(A[0] * ux + A[1] * uz) + a.wid / 2 * Math.abs(A[2] * ux + A[3] * uz);
    const rb = b.len / 2 * Math.abs(B[0] * ux + B[1] * uz) + b.wid / 2 * Math.abs(B[2] * ux + B[3] * uz);
    if (ra + rb - Math.abs(dx * ux + dz * uz) <= 0) return false;
  }
  return true;
}
