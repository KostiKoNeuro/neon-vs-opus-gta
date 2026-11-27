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
  }

  // -------------------------------------------------------------- menus --
  buildMenus() {
    const t = document.createElement('div'); t.id = 'g-title'; t.className = 'g-menu on';
    t.innerHTML = `<div class="k">VESPERRA</div><div class="n">${GAME_NAME}</div>
      <div class="p">One long evening. One stolen car. Every cop in the city on your tail before the sun goes down.</div>
      <div class="start">CLICK OR PRESS ENTER TO PLAY</div>
      <div class="g-links"><span class="g-btn" data-act="watch">Watch the city (tour)</span><span class="g-btn" data-act="fly">Free flight</span></div>
      <div class="g-ctl">
        <div><b>WASD</b>walk / drive</div><div><b>Mouse</b>look around</div><div><b>F</b>enter / steal / exit car</div>
        <div><b>Shift</b>sprint</div><div><b>Space</b>jump / handbrake</div><div><b>Left click</b>punch / shoot</div>
        <div><b>Right click</b>aim pistol</div><div><b>Esc</b> or <b>P</b>pause &amp; menu</div><div><b>M</b>sound on / off</div>
      </div>`;
    document.body.appendChild(t);
    const p = document.createElement('div'); p.id = 'g-pause'; p.className = 'g-menu';
    p.innerHTML = `<h2>PAUSED</h2><div class="col">
      <span class="g-btn" data-act="resume">Resume</span>
      <span class="g-btn" data-act="watch">Watch the city (cinematic tour)</span>
      <span class="g-btn" data-act="fly">Free flight over the city</span>
      <span class="g-btn" data-act="skip">Skip to next time of day</span></div>
      <div class="info" id="g-pinfo"></div>
      <div class="info"><b>WASD</b> walk / drive · <b>Mouse</b> look · <b>F</b> car · <b>Shift</b> sprint · <b>Space</b> jump / handbrake · <b>LMB</b> punch / shoot · <b>RMB</b> aim · <b>M</b> sound</div>`;
    document.body.appendChild(p);
    const w = document.createElement('div'); w.id = 'g-watch'; w.innerHTML = '<span class="g-btn" data-act="back">◂ Back to the game (Enter)</span>';
    document.body.appendChild(w);
    const fps = document.createElement('div'); fps.id = 'g-fpsg'; this.hud.root.appendChild(fps);
    const act = (a) => {
      if (a === 'resume' || a === 'back') this.resume();
      if (a === 'watch') this.watch('tour');
      if (a === 'fly') this.watch('fly');
      if (a === 'skip') { const k = this.tod.nextKey(); this.hud.toast('Time skips to ' + this.tod.clock + (k ? ' · ' + k[1] : '')); }
    };
    for (const el of [t, p, w]) el.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) { e.stopPropagation(); act(b.dataset.act); } else if (el === t) this.start(); });
    this.menus = { t, p, w };
    document.getElementById('loading')?.querySelector('.t') && (document.querySelector('#loading .t').textContent = 'LAST LIGHT', document.querySelector('#loading .s').textContent = 'a Vesperra story');
    this.oldHud(false);
  }
  oldHud(on) { for (const id of ['title', 'help', 'mode']) { const e = document.getElementById(id); if (e) e.style.display = on ? '' : 'none'; } }
  start() {
    if (this.state === 'play') return;
    this.menus.t.classList.remove('on');
    if (!this.started) {
      this.started = true;
      this.tod.setHour(17.45); this.tod.paused = false; this.tod.rate = 1 / 42;
      const s = this.mission.startPoint();
      this.spawnAt(s.x, s.z, s.h);
      this.money = 150;
      this.mission.begin();
    }
    this.resume();
  }
  resume() {
    this.state = 'play';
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
      if (this.state === 'title') { if (k === 'enter' || k === ' ') { e.preventDefault(); this.start(); } return; }
      if (this.state === 'watch') { if (k === 'enter' || k === 'escape') { e.stopImmediatePropagation(); this.started ? this.resume() : this.backToTitle(); } return; }
      if (this.state === 'pause') { if (k === 'escape' || k === 'p' || k === 'enter') { e.stopImmediatePropagation(); this.resume(); } return; }
      if (this.state !== 'play') return;
      if (k === 'escape' || k === 'p') { this.pause(); e.stopImmediatePropagation(); return; }
      if (k === 'm') return;   // sound toggle stays with the city
      e.stopImmediatePropagation();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
      if (!e.repeat && (k === 'f' || k === 'enter')) this.toggleCar();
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
  backToTitle() { this.state = 'title'; this.menus.w.classList.remove('on'); this.menus.t.classList.add('on'); this.oldHud(false); this.ctl.locked = false; this.ctl.setMode('tour'); }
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
  addMoney(n, why) { this.money = Math.max(0, this.money + n); if (n > 0) { this.sfx.cash(); if (why) this.hud.toast(`<b style="color:#b8f5a0">+$${n.toLocaleString('en-US')}</b> ${why}`, '#b8f5a0'); } }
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
  toggleCar() {
    const p = this.player;
    if (p.dead || p.downT > 0 || p.cuffT > 0) return;
    if (p.car) return this.exitCar();
    const v = this.nearCar(); if (!v) return;
    const wasAI = !v.ctrl, wasCop = v.type === 'police' && (v.ctrl === 'cop' || !v.ctrl);
    if (v.ctrl === 'cop' && v.copUnit) { const u = v.copUnit; this.police.units.splice(this.police.units.indexOf(u), 1); if (u.off) { u.off.unit = null; u.off.leave = true; } v.copUnit = null; }
    this.traffic.claim(v, 'player');
    if (wasAI || v.ctrl === 'player') initPhys(v);
    if (!v.spec) initPhys(v);
    v.siren = false;
    p.car = v; this.fig.visible = false;
    this.sfx.door();
    const name = (SPECS[v.type] || SPECS.sedan).name;
    if (wasAI) {
      // the driver bails out and runs
      const w = this.people.list.find(q => !q.active);
      if (w) { w.active = true; w.zone = null; w.x = v.x - Math.cos(v.heading) * 1.6; w.z = v.z + Math.sin(v.heading) * 1.6; w.y = v.y + 0.05; w.mode = 'flee'; w.fleeT = 8; w.heading = v.heading + Math.PI / 2; }
      this.people.scare(v.x, v.z, 18, 5);
      this.police.crime(wasCop ? 'cop' : 'jack', v.x, v.z);
      this.hud.toast(`Stole a <b>${name}</b>`);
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
    if (!ok) { this.hud.toast('No room to get out here'); return; }
    p.y = this.world.surface(p.x, p.z, v.y); p.vx = v.vx * 0.5; p.vz = v.vz * 0.5; p.vy = 0; p.h = v.heading;
    if (v.speed > 12) { p.downT = 1.2; p.hp -= Math.min(30, v.speed); }
    v.ctrl = 'phys'; p.car = null; this.fig.visible = true;
    this.sfx.door();
  }
  horn() { const p = this.player; if (!p.car) return; this.sfx.tone([392, 466], 0.35, 0.12, 'square', 0); const v = p.car; this.people.scare(v.x + Math.sin(v.heading) * 10, v.z + Math.cos(v.heading) * 10, 9, 2); }

  // ------------------------------------------------------------- update --
  update(rawDt) {
    if (this.state === 'title' || this.state === 'watch') { this.fx.update(rawDt); return; }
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
    this.mission.update(dt);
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
    const mx = (this.key('d', 'arrowright') ? 1 : 0) - (this.key('a', 'arrowleft') ? 1 : 0);
    const mz = (this.key('w', 'arrowup') ? 1 : 0) - (this.key('s', 'arrowdown') ? 1 : 0);
    const fwx = Math.sin(this.yaw), fwz = Math.cos(this.yaw), rx = -fwz, rz = fwx;
    let wx = fwx * mz + rx * mx, wz = fwz * mz + rz * mx; const wl = Math.hypot(wx, wz);
    p.aim = this.rmb && !p.dead ? Math.min(1, p.aim + dt * 6) : Math.max(0, p.aim - dt * 6);
    const can = !p.dead && p.downT <= 0 && p.cuffT <= 0;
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
    this.hud.hint(near ? `<kbd>F</kbd> ${near.ctrl ? 'Get in' : 'Steal'} the ${(SPECS[near.type] || SPECS.sedan).name.toLowerCase()}` : '');
    // figure
    this.fig.position.set(p.x, p.y, p.z); this.fig.rotation.y = p.h; this.fig.visible = true;
    animateFigure(this.fig, p.speed, dt, { punch: p.punchT > 0 ? 1 - p.punchT / 0.38 : 0, fall: p.dead ? 1 : p.downT > 0 ? Math.min(1, p.downT * 1.5) : 0, aim: p.aim, air: p.air, hands: p.cuffT > 0 });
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
    p.shootT = 0.32;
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
    const n = Math.max(1, Math.ceil(dt / 0.017));
    let imp = 0;
    for (let i = 0; i < n; i++) imp = Math.max(imp, stepCar(v, { thr: p.dead ? 0 : thr, steer: this.steerS, hand }, dt / n, this.world));
    if (imp > 5) this.carImpact(v, imp);
    // tyre marks + smoke when sliding
    if (v.skid > 0.3 && v.speed > 4) {
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      for (const side of [-1, 1]) { const x = v.x - s * v.len * 0.32 + c * side * (v.wid / 2 - 0.25), z = v.z - c * v.len * 0.32 - s * side * (v.wid / 2 - 0.25); this.fx.skid(x, v.y, z, v.heading, Math.max(0.4, v.speed * dt * 1.1)); if (Math.random() < 0.3) this.fx.dust(x, v.y, z); }
    }
    p.x = v.x; p.y = v.y; p.z = v.z; p.vx = v.vx; p.vz = v.vz; p.h = v.heading; p.speed = v.speed;
    this.engine = { rpm: Math.min(1, Math.abs(v.lastVF || 0) / v.spec.top), thr: Math.abs(thr), squeal: v.skid };
    this.hud.hint(v.speed < 2 && this.time - (this.enterT || 0) < 0 ? '' : '');
    // bust check: stopped next to the police
    if (this.police.stars > 0 && v.speed < 1.6) {
      let close = false;
      for (const u of this.police.units) if (Math.hypot(u.v.x - v.x, u.v.z - v.z) < 8.5) close = true;
      for (const o of this.police.officers) if (!o.inCar && o.down <= 0 && Math.hypot(o.x - v.x, o.z - v.z) < 3.5) close = true;
      p.bustK = close ? p.bustK + dt / 2.6 : Math.max(0, p.bustK - dt);
    } else p.bustK = Math.max(0, p.bustK - dt * 2);
    if (p.bustK >= 1) this.busted();
  }
  damageCar(v, d, byPlayer) {
    if (v.hp === undefined || v.hp === null) v.hp = (SPECS[v.type] || SPECS.sedan).hp;
    if (v.invuln) d *= 0.15;
    const before = v.hp; v.hp -= d;
    const sp = (SPECS[v.type] || SPECS.sedan).hp;
    this.traffic.tint(v, 0.35 + 0.65 * Math.max(0, v.hp) / sp);
    if (before > 0 && v.hp <= 0) {
      if (v.noExplode) { v.hp = 0; v.burn = 0; }
      else { v.burn = 5.5; if (v === this.player.car) this.hud.toast('<b style="color:#ff8a5c">Your car is on fire — get out!</b>', '#ff5a3c'); }
      if (v.type === 'police' && byPlayer) this.police.crime('killcop', v.x, v.z);
      this.mission.onCarDestroyed(v);
    }
  }
  carImpact(v, imp) {
    const mine = v === this.player.car;
    this.damageCar(v, Math.max(0, imp - 7) * (mine ? 1.5 : 0.5) / Math.sqrt(v.spec ? v.spec.mass : 1.4), mine);
    if (mine) { this.sfx.crash(Math.min(1, imp / 25)); this.shake = Math.min(0.8, imp / 30); }
    this.fx.sparks(v.x + Math.sin(v.heading) * v.len / 2, v.y + 0.6, v.z + Math.cos(v.heading) * v.len / 2, Math.min(20, imp | 0));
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
    this.fx.explosion(v.x, v.y, v.z);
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
      this.hud.banner('LIGHTS OUT', 'You were taken to St. Alba Clinic · −$200', 4, '#ff6a5a');
      this.sfx.fail(); this.respawnAt = 'hospital';
      this.mission.fail('You went down.');
    }
  }
  busted() {
    const p = this.player;
    if (p.dead) return;
    p.dead = true; p.cuffT = 4; this.deadT = 4.2; this.faded = false; this.timeScale = 0.6; p.bustK = 0;
    if (p.car) { const v = p.car; this.exitCarForce(); v.ctrl = 'phys'; v.vx = v.vz = 0; }
    this.hud.banner('CUFFED', 'Released from Meridian Precinct · bail −$300', 4, '#7fb2ff');
    this.sfx.fail(); this.respawnAt = 'precinct';
    this.mission.fail('You were arrested.');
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
  updateCamera(dt) {
    const cam = this.camera, p = this.player, W = this.world;
    this.mouseT += dt;
    const sens = 0.0026;
    this.yaw -= this.mdx * sens; this.pitch = clamp(this.pitch + this.mdy * sens * 0.8, -0.45, 1.25); this.mdx = 0; this.mdy = 0;
    const tgt = new THREE.Vector3();
    let dist, fov = 62;
    if (p.car) {
      const v = p.car;
      if (this.mouseT > 1.1) {
        const back = v.lastVF < -4;
        const want = back ? v.heading + Math.PI : (v.speed > 3 ? Math.atan2(v.vx, v.vz) * 0.35 + v.heading * 0.65 + (Math.abs(wrap(Math.atan2(v.vx, v.vz) - v.heading)) > 1.5 ? 0 : 0) : v.heading);
        this.yaw += wrap(want - this.yaw) * Math.min(1, dt * (back ? 1.5 : 3.2));
        this.pitch += (0.2 - this.pitch) * Math.min(1, dt * 2);
      }
      tgt.set(v.x, v.y + 1.5 + v.len * 0.05, v.z);
      dist = 5.4 + v.len * 0.55 + Math.min(5, v.speed * 0.08);
      fov = 62 + Math.min(14, v.speed * 0.3);
    } else {
      tgt.set(p.x, p.y + 1.55, p.z);
      dist = p.aim > 0.3 ? 2.6 : p.dead ? 6 : 4.2;
      if (p.aim > 0) { tgt.x += -Math.cos(this.yaw) * 0.55 * p.aim; tgt.z += Math.sin(this.yaw) * 0.55 * p.aim; }
      fov = 62 - p.aim * 10;
    }
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dx = -Math.sin(this.yaw) * cp, dz = -Math.cos(this.yaw) * cp, dy = sp;
    // pull in when a wall is in the way
    let k = dist;
    for (let s = 0.6; s <= dist; s += 0.4) {
      const x = tgt.x + dx * s, z = tgt.z + dz * s, y = tgt.y + dy * s;
      const c = this.city.cellAt(x, z);
      if (c === T.BUILDING || y < Math.max(this.city.terrainHeight(x, z), -1) + 0.25) { k = Math.max(0.8, s - 0.5); break; }
    }
    this.camD = this.camD === undefined ? k : (k < this.camD ? k : this.camD + (k - this.camD) * Math.min(1, dt * 3));
    cam.position.set(tgt.x + dx * this.camD, tgt.y + dy * this.camD, tgt.z + dz * this.camD);
    const gy = W.surface(cam.position.x, cam.position.z, cam.position.y);
    if (gy < 1e5 && cam.position.y < gy + 0.4) cam.position.y = gy + 0.4;
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.8); const s = this.shake * 0.25; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s; }
    cam.lookAt(tgt.x - dx * 4, tgt.y - dy * 4 + (p.car ? 0.2 : 0), tgt.z - dz * 4);
    if (Math.abs(cam.fov - fov) > 0.1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
    if (Math.abs(cam.near - 0.3) > 0.01) { cam.near = 0.3; cam.updateProjectionMatrix(); }
    this.ctl.lookTarget.copy(tgt);
  }

  // ---------------------------------------------------------------- HUD --
  hudUpdate(dt) {
    const p = this.player, H = this.hud, P = this.police;
    H.tick(dt);
    H.money(this.money);
    H.wanted(P.stars, P.searching, P.escape);
    H.health(p.hp, p.car ? Math.max(0, p.car.hp) / p.car.spec.hp : null);
    H.speed(p.car ? p.car.speed * 3.6 : null, p.car ? p.car.spec.name : '');
    H.bust(p.bustK > 0.05 && !p.dead ? p.bustK : 0);
    H.extra(`Sunstones ${this.mission.tokensFound}/${this.mission.tokens.length}`);
    document.getElementById('g-cross').style.display = p.aim > 0.5 && !p.car ? 'block' : 'none';
    this.hurtV = Math.max(0, (this.hurtV || 0) - dt * 0.8);
    if (this.lastHp !== undefined && p.hp < this.lastHp - 0.5) this.hurtV = Math.min(0.6, this.hurtV + (this.lastHp - p.hp) * 0.03);
    this.lastHp = p.hp;
    H.hurt(this.hurtV + (p.hp < 25 && !p.dead ? 0.2 + 0.1 * Math.sin(this.time * 6) : 0));
    this.mapT = (this.mapT || 0) - dt;
    if (this.mapT <= 0) {
      this.mapT = 1 / 30;
      const blips = this.mission.blips();
      const flash = (this.time * 4 | 0) % 2;
      for (const u of P.units) blips.push({ x: u.v.x, z: u.v.z, color: flash ? '#ff3b3b' : '#3b7bff', r: 4.5 });
      for (const o of P.officers) if (!o.inCar && !o.leave) blips.push({ x: o.x, z: o.z, color: '#3b7bff', r: 3 });
      if (P.heli.on) blips.push({ x: P.heli.x, z: P.heli.z, color: '#9fd0ff', r: 5, shape: 'sq' });
      const R = p.car ? 130 + Math.min(120, p.car.speed * 3) : 110;
      H.drawMap(p.x, p.z, this.yaw, p.h, R, blips, P.stars > 0 && P.searching ? { x: P.last.x, z: P.last.z, r: 60 + P.stars * 20 } : null);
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
