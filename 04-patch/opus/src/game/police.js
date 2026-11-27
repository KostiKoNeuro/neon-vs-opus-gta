// The law: wanted stars that grow the longer a chase lasts, patrol cars that
// route through the street graph and ram you, officers who get out and cuff
// you, gunfire from two stars, and a helicopter with a searchlight from four.
import * as THREE from 'three';
import { initPhys, stepCar } from './physics.js';
import { makeFigure, animateFigure, COP_LOOK } from './actors.js';

const UNITS = [0, 2, 3, 5, 6, 8];
const ESCALATE = 32;            // seconds of chase per extra star

export class Police {
  constructor(game) {
    this.g = game; this.stars = 0; this.heat = 0; this.units = [];
    this.seenT = 0; this.escape = 0; this.chaseT = 0; this.last = { x: 0, z: 0 };
    this.spawnT = 0; this.routeT = 0; this.goal = -1;
    this.officers = [];
    this.pendingWitness = [];
    this.buildHeli();
  }
  // the very first chase of a new game is a gentle one (one slow cruiser)
  get searching() { return this.stars > 0 && this.seenT > 1.5; }

  // ----------------------------------------------------------------- crimes --
  crime(kind, x, z) {
    const g = this.g, p = g.player;
    if (g.mode === 'free') return;
    const seen = this.copSees(x, z, 1.25);
    const base = { assault: 1, hitped: 1, jack: 1, copcar: 2, cop: 2, shoot: 2, wreck: 1, killcop: 3 }[kind] || 1;
    if (seen || kind === 'cop' || kind === 'copcar' || kind === 'killcop') {
      this.raise(Math.max(this.stars + (this.stars >= base ? (kind === 'killcop' || kind === 'cop' ? 1 : 0) : 0), base), kind);
      this.last.x = p.x; this.last.z = p.z; this.seenT = 0;
    } else {
      // a witness may phone it in
      const chance = { assault: 0.6, hitped: 0.75, jack: 0.55, shoot: 0.9, wreck: 0.35 }[kind] ?? 0.5;
      if (Math.random() < chance) this.pendingWitness.push({ t: 2 + Math.random() * 2, stars: base, kind, x, z });
    }
  }
  raise(n, why) {
    n = Math.min(5, n);
    if (n <= this.stars) return;
    const was = this.stars; this.stars = n; this.chaseT = 0; this.escape = 0;
    if (was === 0) { this.seenT = 0; this.last.x = this.g.player.x; this.last.z = this.g.player.z; }
    this.g.sfx.star();
    const t = { assault: 'Assault reported', hitped: 'Hit-and-run reported', jack: 'Car theft reported', copcar: 'Ramming a police car', cop: 'Assaulting an officer', shoot: 'Shots fired', wreck: 'Reckless driving', killcop: 'Police vehicle destroyed', heat: 'Heat rising — more units', mission: '' }[why];
    if (t) this.g.hud.toast(`<b style="color:#ffd23a">${'★'.repeat(n)}</b> ${t}`, '#ffd23a');
  }
  set(n) { if (n > this.stars) this.raise(n, 'mission'); }
  clear(quiet) {
    if (this.stars > 0 && !quiet) { this.g.hud.toast('You lost the police. <b style="color:#7fd8ff">Wanted level cleared</b>', '#7fd8ff'); this.g.sfx.pickup(); }
    if (this.rookie && this.stars > 0) this.rookieDone = true;
    this.stars = 0; this.escape = 0; this.chaseT = 0; this.pendingWitness.length = 0; this.rookie = false;
    for (const u of this.units) this.dismiss(u);
    this.units.length = 0;
    for (const o of this.officers) o.leave = true;
  }
  dismiss(u) {
    const v = u.v; v.siren = false;
    if (v.ctrl === 'cop') v.ctrl = 'phys';
    v.copUnit = null;
    if (u.off && !u.off.leave) u.off.leave = true;
  }
  copSees(x, z, k = 1) {
    const g = this.g, night = g.tod.night;
    const R = (70 - 28 * night) * k * (this.stars >= 4 ? 1.3 : 1);
    for (const u of this.units) { const v = u.v; const d = Math.hypot(v.x - x, v.z - z); if (d < R && g.world.los(v.x, v.z, x, z)) return true; }
    for (const o of this.officers) { if (o.leave) continue; const d = Math.hypot(o.x - x, o.z - z); if (d < R * 0.8 && g.world.los(o.x, o.z, x, z)) return true; }
    // plain patrol cars in traffic
    for (const v of g.traffic.vehicles) { if (!v.active || v.type !== 'police' || v.ctrl) continue; const d = Math.hypot(v.x - x, v.z - z); if (d < R * 0.8 && g.world.los(v.x, v.z, x, z)) return true; }
    if (this.heli.on && Math.hypot(this.heli.x - x, this.heli.z - z) < 95) return true;
    return false;
  }

  // ----------------------------------------------------------------- spawn --
  spawnUnit() {
    const g = this.g, p = g.player, tr = g.traffic;
    // recruit a nearby patrol car first
    let v = null;
    // (not one that is right next to you: they have to find you first)
    for (const c of tr.vehicles) { if (!c.active || c.ctrl || c.type !== 'police') continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < 220 && d > (this.rookie ? 150 : 90)) { v = c; break; } }
    if (!v) {
      for (const c of tr.vehicles) if (!c.active && !c.ctrl && c.type === 'police') { v = c; break; }
      if (!v) return;
      // a node 120-240 m away, out of sight, preferably ahead of where we're going
      const nodes = g.city.nodes, cam = g.camera;
      const ax = p.x + (p.vx || 0) * 3, az = p.z + (p.vz || 0) * 3;
      let best = null, bs = -1e9;
      for (let k = 0; k < 40; k++) {
        const n = nodes[(Math.random() * nodes.length) | 0];
        if (!g.world.adj[n.id].length) continue;
        const d = Math.hypot(n.x - p.x, n.z - p.z);
        if (d < (this.rookie ? 170 : 110) || d > 260) continue;
        if (tr.isVisible(n.x, 1, n.z, 6) && d < 200) continue;
        if (g.world.surface(n.x, n.z, 0) > 1) continue;
        const s = -Math.hypot(n.x - ax, n.z - az) + Math.random() * 60;
        if (s > bs) { bs = s; best = n; }
      }
      if (!best) return;
      void cam;
      tr.claim(v, 'cop');
      v.x = best.x; v.z = best.z; v.y = g.world.surface(best.x, best.z, 0); v.speed = 0; v.heading = Math.atan2(p.x - best.x, p.z - best.z);
      v.hp = null;
    } else tr.claim(v, 'cop');
    v.ctrl = 'cop'; v.siren = true; initPhys(v); v.wreck = false;
    const u = { v, stuckT: 0, revT: 0, off: null, shootT: 1 + Math.random(), ramT: 0 };
    v.copUnit = u;
    this.units.push(u);
  }

  // ---------------------------------------------------------------- update --
  update(dt) {
    const g = this.g, p = g.player;
    if (g.mode === 'free') { if (this.stars > 0) this.clear(true); this.pendingWitness.length = 0; this.updateOfficers(dt); this.updateHeli(dt); return; }
    if (this.rookieCall > 0) { this.rookieCall -= dt; if (this.rookieCall <= 0 && this.stars === 0) { this.rookie = true; this.rookieT = 0; this.raise(1, 'jack'); g.hud.toast('<b style="color:#ffb36b">Brisa:</b> The owner called it in. One cruiser is coming &mdash; lose it!', '#ffb36b'); } }
    for (let i = this.pendingWitness.length - 1; i >= 0; i--) {
      const w = this.pendingWitness[i]; w.t -= dt;
      if (w.t <= 0) { this.pendingWitness.splice(i, 1); if (this.stars < w.stars) { this.raise(w.stars, w.kind); this.seenT = 0; this.last.x = p.x; this.last.z = p.z; } }
    }
    if (this.stars > 0) {
      // first chase: dispatch tracks you for a few seconds so the cruiser finds you,
      // then it is a fair one-on-one you can shake off
      if (this.rookie) this.rookieT = (this.rookieT || 0) + dt;
      const seen = this.copSees(p.x, p.z) || (this.rookie && this.rookieT < 16 && !(this.units[0] && Math.hypot(this.units[0].v.x - p.x, this.units[0].v.z - p.z) < 45 && this.rookieT > 9));
      if (seen) { this.seenT = 0; this.last.x = p.x; this.last.z = p.z; this.escape = Math.max(0, this.escape - dt * 0.5); }
      else this.seenT += dt;
      // escape: stay out of sight
      const need = this.rookie ? 5 : 7 + this.stars * 2.6;
      if (this.seenT > 1.5) { this.escape += dt / need; if (this.escape >= 1) this.clear(); }
      // the longer it lasts, the hotter it gets
      if (this.stars > 0 && this.seenT < 4 && !g.mission.noEscalate && !this.rookie) {
        this.chaseT += dt;
        if (this.chaseT > ESCALATE * (0.8 + this.stars * 0.2) && this.stars < 5) this.raise(this.stars + 1, 'heat');
      }
      // keep enough units around
      this.spawnT -= dt;
      const alive = this.units.length;
      if (alive < (this.rookie ? 1 : UNITS[this.stars]) && this.spawnT <= 0) { this.spawnT = 2.2 - this.stars * 0.25; this.spawnUnit(); }
      // route tree toward the last known position
      this.routeT -= dt;
      if (this.routeT <= 0) { this.routeT = 0.8; const tgt = this.seenT < 2 ? p : this.last; this.goal = g.world.nearestNode(tgt.x, tgt.z); if (this.goal >= 0) g.world.routeTo(this.goal); }
    }
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (!u.v.active || u.v.ctrl !== 'cop') { if (u.off) u.off.leave = true; this.units.splice(i, 1); continue; }
      this.driveUnit(u, dt);
      // too far behind: recycle
      const d = Math.hypot(u.v.x - p.x, u.v.z - p.z);
      if (d > 420 && !g.traffic.isVisible(u.v.x, 1, u.v.z, 6)) { g.traffic.release(u.v); this.units.splice(i, 1); }
    }
    this.updateOfficers(dt);
    this.updateHeli(dt);
  }

  driveUnit(u, dt) {
    const g = this.g, v = u.v, p = g.player, W = g.world;
    if (v.hp <= 0) { v.siren = false; v.ctrl = 'wreck'; return; }
    const px = p.x, pz = p.z;
    const d = Math.hypot(px - v.x, pz - v.z);
    // officer on foot? the car waits
    if (u.off && !u.off.inCar) { stepCar(v, { thr: 0, steer: 0, hand: true }, dt, W); return; }
    // choose where to drive
    let tx, tz;
    const seeP = this.seenT < 2;
    const direct = seeP && d < 55 && W.los(v.x, v.z, px, pz);
    if (direct) {
      const lead = Math.min(1.2, d / 30);
      tx = px + (p.vx || 0) * lead; tz = pz + (p.vz || 0) * lead;
    } else {
      u.navT = (u.navT || 0) - dt;
      if (u.navT <= 0 || !u.wp) {
        u.navT = 0.4;
        const e = W.nearestEdge(v.x, v.z);
        const ends = [e.a, e.b].map(id => g.city.nodes[id]);
        let best = null, bc = Infinity;
        for (const n of ends) { const c = Math.hypot(n.x - v.x, n.z - v.z) + W.dist[n.id]; if (c < bc) { bc = c; best = n; } }
        if (best && Math.hypot(best.x - v.x, best.z - v.z) < 12) { const nx = W.next[best.id]; if (nx >= 0 && nx !== best.id) best = g.city.nodes[nx]; }
        u.wp = best;
        if (best && best.id === this.goal) u.wp = { x: seeP ? px : this.last.x, z: seeP ? pz : this.last.z };
      }
      tx = u.wp ? u.wp.x : px; tz = u.wp ? u.wp.z : pz;
    }
    const want = Math.atan2(tx - v.x, tz - v.z);
    let da = want - v.heading; da = Math.atan2(Math.sin(da), Math.cos(da));
    let thr = 1, steer = Math.max(-1, Math.min(1, da * 2.2)), hand = false;
    const vF = v.vx * Math.sin(v.heading) + v.vz * Math.cos(v.heading);
    if (Math.abs(da) > 0.7 && vF > 14) thr = -0.6;
    if (Math.abs(da) > 1.2 && vF > 8) hand = true;
    if (Math.abs(da) > 2.2 && vF < 6) { thr = -1; steer = -steer; }
    // slow when arriving next to the player on foot
    if (!p.car && d < 14 + vF * vF / 30) thr = vF > 3 ? -1 : 0;
    const cap = this.rookie ? 0.55 : [0, 0.72, 0.82, 0.9, 0.95, 1][this.stars] || 0.8;
    if (vF > v.spec.top * cap) thr = Math.min(thr, 0);
    // unstick: reverse out if pinned
    if (u.revT > 0) { u.revT -= dt; thr = -1; steer = -Math.sign(da || 1); hand = false; }
    else if (v.speed < 1.2 && (thr > 0.5 || p.car)) { u.stuckT += dt; if (u.stuckT > 1.4) { u.revT = 1.1; u.stuckT = 0; } }
    else u.stuckT = Math.max(0, u.stuckT - dt);
    const imp = stepCar(v, { thr, steer, hand }, dt, W);
    if (imp > 6) g.carImpact(v, imp);
    // get out when the suspect is on foot nearby
    if (!p.car && !p.dead && d < 22 && v.speed < 3 && this.stars > 0) this.dropOfficer(u);
    // shoot from the car at 3+ stars
    u.shootT -= dt;
    if (this.stars >= 3 && p.car && d < 26 && u.shootT <= 0 && W.los(v.x, v.z, px, pz)) { u.shootT = 1.2 + Math.random(); g.copShoots(v.x, v.y + 1.3, v.z, 0.35); }
  }

  dropOfficer(u) {
    if (u.off) { if (u.off.inCar) { u.off.inCar = false; const v = u.v; u.off.x = v.x - Math.cos(v.heading) * 1.4; u.off.z = v.z + Math.sin(v.heading) * 1.4; u.off.fig.visible = true; } return; }
    const v = u.v;
    const fig = makeFigure(COP_LOOK); this.g.scene.add(fig);
    const o = { fig, x: v.x - Math.cos(v.heading) * 1.4, z: v.z + Math.sin(v.heading) * 1.4, y: v.y, h: v.heading, unit: u, shootT: 1.5, down: 0, hp: 2, inCar: false, leave: false, sp: 0 };
    u.off = o; this.officers.push(o);
    this.g.sfx.door();
  }

  updateOfficers(dt) {
    const g = this.g, p = g.player, W = g.world;
    for (let i = this.officers.length - 1; i >= 0; i--) {
      const o = this.officers[i];
      if (o.inCar) { o.fig.visible = false; if (!o.unit || !o.unit.v.active) { g.scene.remove(o.fig); this.officers.splice(i, 1); } continue; }
      let mvx = 0, mvz = 0, sp = 0;
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
      if (o.down > 0) { o.down -= dt; }
      else if (o.leave || this.stars === 0) {
        // walk back to the car, or just go away once nobody looks
        const v = o.unit && o.unit.v;
        if (v && v.active && v.ctrl !== 'wreck') { const ex = v.x - o.x, ez = v.z - o.z, e = Math.hypot(ex, ez); if (e < 2.5) { this.g.scene.remove(o.fig); this.officers.splice(i, 1); if (o.unit) o.unit.off = null; continue; } mvx = ex / e; mvz = ez / e; sp = 3; }
        if (!g.traffic.isVisible(o.x, 1, o.z, 2) || !v || !v.active) { g.scene.remove(o.fig); this.officers.splice(i, 1); if (o.unit) o.unit.off = null; continue; }
      } else if (p.car) {
        // suspect drove off: back to the car
        const v = o.unit && o.unit.v;
        if (v && v.active && v.ctrl === 'cop') { const ex = v.x - o.x, ez = v.z - o.z, e = Math.hypot(ex, ez); if (e < 2.5) { o.inCar = true; continue; } mvx = ex / e; mvz = ez / e; sp = 6; }
        else o.leave = true;
      } else if (!p.dead) {
        if (d > 1.1) { mvx = dx / d; mvz = dz / d; sp = d > 6 ? 6.3 : 4; }
        // shoot at 2+ stars when not in reach
        o.shootT -= dt;
        if (this.stars >= 2 && d > 5 && d < 28 && o.shootT <= 0 && W.los(o.x, o.z, p.x, p.z)) { o.shootT = 0.9 + Math.random() * 0.8; o.aim = 0.6; g.copShoots(o.x, o.y + 1.4, o.z, p.speed < 1 ? 0.45 : 0.3); }
      }
      if (o.aim > 0) { o.aim -= dt; sp *= 0.3; }
      if (sp > 0) {
        const nx = o.x + mvx * sp * dt, nz = o.z + mvz * sp * dt;
        if (!W.blocked(nx, o.z, o.y, 0.5, 0.3)) o.x = nx; if (!W.blocked(o.x, nz, o.y, 0.5, 0.3)) o.z = nz;
        o.h = Math.atan2(mvx, mvz);
      } else if (d < 30) o.h = Math.atan2(dx, dz);
      o.y = Math.max(0, W.surface(o.x, o.z, o.y)); if (o.y > 1e5) o.y = 0;
      o.fig.position.set(o.x, o.y, o.z); o.fig.rotation.y = o.h; o.fig.visible = true;
      animateFigure(o.fig, sp, dt, { fall: o.down > 0 ? Math.min(1, o.down * 2) : 0, aim: o.aim > 0 ? 1 : 0 });
    }
    // an officer within arm's reach cuffs a suspect who is not running away
    if (!p.car && !p.dead) {
      const near = this.stars > 0 && this.officers.some(o => !o.inCar && !o.leave && o.down <= 0 && Math.hypot(o.x - p.x, o.z - p.z) < 1.7);
      p.bustK = near && p.speed < 4 ? p.bustK + dt / 1.8 : Math.max(0, p.bustK - dt * 0.7);
      if (p.bustK >= 1) g.busted();
    }
  }

  // ---------------------------------------------------------- helicopter --
  buildHeli() {
    const g = new THREE.Group();
    // stage 4: a smoother, glossy police helicopter (still built in code)
    const paint = new THREE.MeshPhysicalMaterial({ color: 0x1b2a52, roughness: 0.35, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1 });
    const white = new THREE.MeshPhysicalMaterial({ color: 0xeef0f2, roughness: 0.35, metalness: 0.2, clearcoat: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.5, metalness: 0.6 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0c1a26, roughness: 0.05, metalness: 0.9, clearcoat: 1 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.15, 2.6, 6, 14).rotateX(Math.PI / 2), paint); body.position.y = 1.3; body.scale.set(1, 0.95, 1); g.add(body);
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(1.18, 2.2, 4, 14).rotateX(Math.PI / 2), white); belly.position.set(0, 1.05, -0.1); belly.scale.set(1.0, 0.55, 1); g.add(belly);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), glass); canopy.rotation.x = Math.PI / 2 - 0.5; canopy.position.set(0, 1.55, 1.55); g.add(canopy);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 5.6, 10).rotateX(Math.PI / 2), paint); tail.position.set(0, 1.75, -4.4); g.add(tail);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.9), paint); fin.position.set(0, 2.35, -7.0); fin.rotation.x = -0.35; g.add(fin);
    const stab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.5), paint); stab.position.set(0, 1.8, -6.3); g.add(stab);
    for (const sx of [-1, 1]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.8, 8).rotateX(Math.PI / 2), dark); skid.position.set(sx * 1.0, -0.05, 0.1); g.add(skid);
      for (const z of [-0.8, 1.0]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), dark); st.position.set(sx * 0.85, 0.3, z); st.rotation.z = sx * 0.35; g.add(st); }
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.5, 10), dark); mast.position.y = 2.55; g.add(mast);
    const rotor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.05, 0.32), dark); rotor.position.y = 2.82; g.add(rotor);
    const rotor2 = rotor.clone(); rotor2.rotation.y = Math.PI / 2; g.add(rotor2);
    const trot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.6, 0.18), dark); trot.position.set(0.15, 2.35, -7.1); g.add(trot);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 })); beacon.position.set(0, 0.55, -0.5); g.add(beacon);
    g.traverse(o => { if (o.isMesh) o.castShadow = false; });
    // searchlight cone
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0),
      new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.g.scene.add(cone); cone.visible = false;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,250,230,1)'); gr.addColorStop(0.7, 'rgba(255,240,200,.5)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const spot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
    spot.renderOrder = 4; this.g.scene.add(spot); spot.visible = false;
    g.visible = false; this.g.scene.add(g);
    this.heli = { mesh: g, rotor, rotor2, cone, spot, beacon, on: false, x: 0, y: 120, z: 0, vx: 0, vz: 0, lx: 0, lz: 0, t: 0 };
  }
  updateHeli(dt) {
    const H = this.heli, p = this.g.player, night = this.g.tod.night;
    const want = this.stars >= 4;
    if (want && !H.on) { H.on = true; H.x = p.x - 220; H.z = p.z - 160; H.y = 90; H.lx = p.x; H.lz = p.z; this.g.hud.toast('A police helicopter joins the chase', '#7fd8ff'); }
    if (!H.on) return;
    H.t += dt;
    const tx = want ? p.x + Math.sin(H.t * 0.3) * 24 : p.x + 800, tz = want ? p.z + Math.cos(H.t * 0.3) * 24 - 10 : p.z - 800;
    const ax = tx - H.x, az = tz - H.z, d = Math.hypot(ax, az), maxV = 27;
    const wx = d > 1 ? ax / d * Math.min(maxV, d * 0.6) : 0, wz = d > 1 ? az / d * Math.min(maxV, d * 0.6) : 0;
    H.vx += (wx - H.vx) * Math.min(1, dt * 1.2); H.vz += (wz - H.vz) * Math.min(1, dt * 1.2);
    H.x += H.vx * dt; H.z += H.vz * dt;
    const gy = Math.max(0, this.g.city.terrainHeight(H.x, H.z));
    const clr = this.g.clearance(H.x, H.z);
    H.y += (Math.max(gy + 42, clr + 18) - H.y) * Math.min(1, dt * 0.8);
    const m = H.mesh; m.visible = true; m.position.set(H.x, H.y, H.z);
    m.rotation.set(H.vz * 0.012, Math.atan2(H.vx, H.vz) || 0, -H.vx * 0.012, 'YXZ');
    m.rotation.set(Math.min(0.3, Math.hypot(H.vx, H.vz) * 0.01), Math.atan2(H.vx, H.vz) || 0, 0, 'YXZ');
    H.rotor.rotation.y += dt * 40; H.rotor2.rotation.y += dt * 40;
    H.beacon.visible = (H.t % 1) < 0.15;
    // searchlight drifts toward the suspect
    const lk = Math.min(1, dt * 1.6); H.lx += (p.x - H.lx) * lk; H.lz += (p.z - H.lz) * lk;
    const show = night > 0.15 && want;
    H.cone.visible = show; H.spot.visible = show;
    if (show) {
      const gy2 = p.y || 0, dx = H.lx - H.x, dz = H.lz - H.z, dy = gy2 - H.y, L = Math.hypot(dx, dy, dz);
      H.cone.position.set(H.x, H.y - 0.5, H.z);
      H.cone.scale.set(7, L, 7);
      H.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(dx / L, dy / L, dz / L));
      H.cone.material.opacity = 0.1 * night;
      H.spot.position.set(H.lx, gy2 + 0.12, H.lz); H.spot.scale.set(15, 1, 15); H.spot.material.opacity = 0.55 * night;
    }
    if (!want && d > 700) { H.on = false; m.visible = false; H.cone.visible = false; H.spot.visible = false; }
  }
}
