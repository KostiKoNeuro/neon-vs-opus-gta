// Story missions, Sunstone collectibles and respray garages.
// Marlo Vey, a getaway driver, comes home to Vesperra for one last job for
// Brisa, the fixer of the Lantern Quarter. Five missions, one evening.
import * as THREE from 'three';
import { T } from '../citydata.js';
import { RNG } from '../rng.js';
import { initPhys, stepCar } from './physics.js';

export class Missions {
  constructor(game) {
    this.g = game; this.idx = 0; this.active = null; this.step = 0; this.timer = null;
    const W = game.world, c = game.city;
    this.street = (x, z) => { const s = game.ctl.findStreet(x, z); return { x: s.x, z: s.z, h: s.axis === 'x' ? 0 : Math.PI / 2 }; };
    this.road = (x, z) => {
      const e = W.nearestEdge(x, z);
      if (e.axis === 'x') { const zz = Math.min(Math.max(z, Math.min(e.z0, e.z1) + 12), Math.max(e.z0, e.z1) - 12); return { x: e.x0 + e.width / 4, z: zz, h: 0 }; }
      const xx = Math.min(Math.max(x, Math.min(e.x0, e.x1) + 12), Math.max(e.x0, e.x1) - 12); return { x: xx, z: e.z0 - e.width / 4, h: Math.PI / 2 };
    };
    this.hospital = this.street(420, 440); this.precinct = this.street(120, -300);
    this.P = {
      start: this.street(284, 70),
      brisa: this.road(-560, -190),
      docks: this.road(-820, 560),
      garage: this.road(1020, -180),
      race: this.road(560, 556),
      spire: this.road(225, -50),
      lighthouse: { x: 700, z: 1030, h: 0 },
    };
    this.defs = makeDefs(this);
    this.giverB = null;
    this.buildTokens();
    this.buildGarages();
    this.noEscalate = false;
    void c; void T;
  }
  startPoint() { return this.P.start; }
  begin() { this.startMission(0); }
  summary() {
    const d = this.defs;
    const done = d.filter(m => m.done).length;
    return `<b>${this.active ? 'Current job: ' + this.active.name : this.idx < d.length ? 'Next job: ' + d[this.idx].name + ' — find the yellow beacon' : 'All jobs done — the city is yours'}</b><br>Jobs ${done}/${d.length} · Sunstones ${this.tokensFound}/${this.tokens.length} · $${this.g.money.toLocaleString('en-US')}`;
  }

  // ---------------------------------------------------------- mission flow --
  startMission(i) {
    const m = this.defs[i]; if (!m) return;
    this.active = m; this.step = -1; this.timer = null; this.noEscalate = false;
    this.removeGiver();
    this.g.hud.banner(m.name.toUpperCase(), m.tag, 3.5, '#ffd9a8');
    this.g.sfx.pickup();
    if (m.intro) setTimeout(() => this.g.hud.toast(`<b style="color:#ffb36b">Brisa:</b> ${m.intro}`, '#ffb36b'), 1200);
    this.next();
  }
  next() {
    const m = this.active; if (!m) return;
    if (this.cur && this.cur.exit) this.cur.exit();
    this.clearMarker();
    this.step++;
    if (this.step >= m.steps.length) return this.pass();
    this.cur = m.steps[this.step];
    if (this.cur.enter) this.cur.enter();
    if (this.cur.time) this.timer = this.cur.time;
    else if (!this.cur.keepTimer) this.timer = null;
  }
  pass() {
    const m = this.active; m.done = true;
    this.g.addMoney(m.reward, 'Job done');
    this.g.hud.banner('JOB DONE', `${m.name} · +$${m.reward.toLocaleString('en-US')}`, 4, '#b8f5a0');
    this.g.sfx.pass();
    if (m.outro) setTimeout(() => this.g.hud.toast(`<b style="color:#ffb36b">Brisa:</b> ${m.outro}`, '#ffb36b'), 2500);
    this.cleanup();
    this.idx++;
    this.offerNext();
  }
  fail(why) {
    if (!this.active) return;
    this.g.hud.toast(`<b style="color:#ff6a5a">Job failed:</b> ${why} Head back to the beacon to retry.`, '#ff6a5a');
    setTimeout(() => this.g.hud.banner('JOB FAILED', why, 3, '#ff6a5a'), this.g.player.dead ? 4500 : 0);
    this.cleanup();
    this.offerNext();
  }
  cleanup() {
    if (this.cur && this.cur.exit) this.cur.exit();
    if (this.active && this.active.cleanup) this.active.cleanup();
    this.clearMarker(); this.active = null; this.cur = null; this.timer = null; this.noEscalate = false;
    this.g.hud.objective('');
  }
  offerNext() {
    const m = this.defs[this.idx];
    this.removeGiver();
    if (!m) { this.g.hud.objective(''); return; }
    const p = m.giver();
    this.giver = p; this.giverB = this.g.beacons.add(p.x, this.g.world.surface(p.x, p.z, 0), p.z, 3.2, 0xffc23a, 60);
    this.cooldown = 3;
  }
  removeGiver() { if (this.giverB) { this.g.beacons.remove(this.giverB); this.giverB = null; this.giver = null; } }
  setMarker(p, r = 4, color = 0xffd23a) { this.clearMarker(); this.marker = { x: p.x, z: p.z, r }; const y = this.g.world.surface(p.x, p.z); this.markerB = this.g.beacons.add(p.x, y < 1e5 ? y : 0, p.z, r, color, 45); }
  clearMarker() { if (this.markerB) this.g.beacons.remove(this.markerB); this.markerB = null; this.marker = null; }
  atMarker(maxSpeed = 99) { const p = this.g.player, m = this.marker; return m && Math.hypot(p.x - m.x, p.z - m.z) < m.r + (p.car ? 1.5 : 0) && p.speed < maxSpeed; }

  update(dt) {
    const g = this.g, p = g.player;
    this.updateTokens(dt);
    this.updateGarages(dt);
    if (p.dead) return;
    if (!this.active) {
      if (this.cooldown > 0) this.cooldown -= dt;
      const m = this.defs[this.idx];
      if (m && this.giver) {
        const d = Math.hypot(p.x - this.giver.x, p.z - this.giver.z);
        if (d < 4.2 && this.cooldown <= 0) {
          if (g.police.stars > 0) g.hud.hint('Lose the police before starting a job');
          else this.startMission(this.idx);
        }
        g.hud.objective(`Next job: <b>${m.name}</b> — drive to the <span style="color:#ffd23a">yellow beacon</span>`);
      }
      return;
    }
    const s = this.cur;
    if (this.timer !== null) { this.timer -= dt; if (this.timer <= 0) { this.fail(s.timeoutMsg || 'Out of time.'); return; } }
    const r = s.update ? s.update(dt) : null;
    if (r === 'next') this.next();
    else if (typeof r === 'string' && r.startsWith('fail:')) this.fail(r.slice(5));
    if (this.active && this.cur === s) {
      let txt = typeof s.text === 'function' ? s.text() : s.text;
      if (this.timer !== null) { const t = Math.max(0, this.timer); txt += `<span class="t">${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}</span>`; }
      g.hud.objective(txt);
    }
  }
  onEnterCar(v) { if (this.cur && this.cur.onCar) this.cur.onCar(v); }
  onCarDestroyed(v) { if (this.cur && this.cur.onDestroyed) this.cur.onDestroyed(v); }

  blips() {
    const b = [];
    if (this.giver && !this.active) b.push({ x: this.giver.x, z: this.giver.z, color: '#ffc23a', r: 7, edge: true, label: '!' });
    if (this.marker) b.push({ x: this.marker.x, z: this.marker.z, color: '#ffd23a', r: 6, edge: true });
    if (this.target && this.target.active) b.push({ x: this.target.x, z: this.target.z, color: '#ff4fd8', r: 6, edge: true, shape: 'sq' });
    for (const gr of this.garages) b.push({ x: gr.x, z: gr.z, color: '#6be38a', r: 5.5, shape: 'sq', label: 'R' });
    const p = this.g.player;
    for (const t of this.tokens) if (!t.found && Math.hypot(t.x - p.x, t.z - p.z) < 90) b.push({ x: t.x, z: t.z, color: '#ffe680', r: 3 });
    return b;
  }

  // ----------------------------------------------------- AI cars for jobs --
  spawnCar(type, near, minD, maxD, opts = {}) {
    const g = this.g, tr = g.traffic, p = g.player;
    let v = tr.vehicles.find(c => c.type === type && !c.active && !c.ctrl);
    if (!v) v = tr.vehicles.find(c => c.type === type && c.active && !c.ctrl && !tr.isVisible(c.x, 1, c.z, 6));
    if (!v) return null;
    let n = null;
    for (let k = 0; k < 80 && !n; k++) {
      const c = g.city.nodes[(Math.random() * g.city.nodes.length) | 0];
      if (!g.world.adj[c.id].length) continue;
      const d = Math.hypot(c.x - near.x, c.z - near.z);
      if (d < minD || d > maxD || g.world.surface(c.x, c.z, 0) > 1) continue;
      if (tr.isVisible(c.x, 1, c.z, 6) && Math.hypot(c.x - p.x, c.z - p.z) < 150) continue;
      n = c;
    }
    if (!n) return null;
    tr.claim(v, opts.ctrl || 'mission');
    v.x = n.x; v.z = n.z; v.y = 0; v.speed = 0; v.heading = 0; v.hp = opts.hp || null;
    initPhys(v); if (opts.hp) v.hp = opts.hp;
    v.missionKeep = true; v.noExplode = !!opts.noExplode; v.wp = n; v.prevWp = null;
    if (opts.color !== undefined) { const M = tr.meshes[type]; v.color = new THREE.Color(opts.color); M.im.setColorAt(v.idx, v.color); M.im.instanceColor.needsUpdate = true; }
    return v;
  }
  // drive along the street graph; `flee` picks streets that lead away from the player
  autodrive(v, dt, flee, cap) {
    const g = this.g, W = g.world, p = g.player, N = g.city.nodes;
    if (v.hp <= 0) { stepCar(v, { thr: 0, steer: 0, hand: true }, dt, W); return; }
    if (!v.wp || Math.hypot(v.wp.x - v.x, v.wp.z - v.z) < 9) {
      const cur = v.wp || N[W.nearestNode(v.x, v.z)];
      let best = null, bs = -Infinity;
      for (const [id] of W.adj[cur.id]) {
        const n = N[id];
        let s = Math.random() * 90 + (flee ? Math.hypot(n.x - p.x, n.z - p.z) : 0);
        if (v.prevWp && id === v.prevWp.id) s -= 1000;
        if (W.surface(n.x, n.z, 0) > 1 && n.z > 1000) s -= 500;
        if (s > bs) { bs = s; best = n; }
      }
      v.prevWp = cur; v.wp = best || cur;
    }
    // keep to the right of the street centre
    const hx = v.wp.x - (v.prevWp ? v.prevWp.x : v.x), hz = v.wp.z - (v.prevWp ? v.prevWp.z : v.z), hl = Math.hypot(hx, hz) || 1;
    const tx = v.wp.x - hz / hl * 3, tz = v.wp.z + hx / hl * 3;
    const want = Math.atan2(tx - v.x, tz - v.z);
    let da = want - v.heading; da = Math.atan2(Math.sin(da), Math.cos(da));
    const vF = v.vx * Math.sin(v.heading) + v.vz * Math.cos(v.heading);
    let thr = vF < cap ? 1 : 0; const steer = Math.max(-1, Math.min(1, da * 2.2));
    if (Math.abs(da) > 0.6 && vF > 12) thr = -0.7;
    v.stuckT = v.speed < 1 ? (v.stuckT || 0) + dt : 0;
    if (v.revT > 0) { v.revT -= dt; thr = -1; }
    else if (v.stuckT > 1.5) { v.revT = 1.2; v.stuckT = 0; }
    stepCar(v, { thr, steer: v.revT > 0 ? -steer : steer, hand: Math.abs(da) > 1.3 && vF > 8 }, dt, W);
    // swerve around a car right ahead
    g.traffic.hash.query(v.x + Math.sin(v.heading) * 6, v.z + Math.cos(v.heading) * 6, 4, (o) => { if (o !== v && o.kind === 'car' && !o.ctrl && Math.hypot(o.x - v.x, o.z - v.z) < 7) { g.traffic.claim(o, 'phys'); initPhys(o); } });
  }

  // ----------------------------------------------------------- Sunstones --
  buildTokens() {
    const c = this.g.city, r = new RNG(2024), pts = [];
    const ok = (x, z) => { const v = c.cellAt(x, z); return v === T.SIDEWALK || v === T.PLAZA || v === T.PARK || v === T.PROMENADE || v === T.PIER || v === T.DOCK; };
    const fixed = [[200, 790], [700, 1100], [-605, -230], [225, -95], [495, -420], [-1040, 760], [330, -700]];
    for (const [x, z] of fixed) pts.push({ x, z });
    for (let k = 0; k < 4000 && pts.length < 24; k++) {
      const x = r.range(-1150, 1400), z = r.range(-680, 600);
      if (!ok(x, z)) continue;
      if (pts.some(p => Math.hypot(p.x - x, p.z - z) < 230)) continue;
      pts.push({ x, z });
    }
    this.tokens = pts.map(p => ({ x: p.x, z: p.z, y: this.g.world.surface(p.x, p.z) < 1e5 ? this.g.world.surface(p.x, p.z) : 0.2, found: false }));
    this.tokensFound = 0;
    const geo = new THREE.OctahedronGeometry(0.55);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffc845, emissive: 0xff9a20, emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.25 });
    this.tokMesh = new THREE.InstancedMesh(geo, mat, this.tokens.length); this.tokMesh.frustumCulled = false;
    this.g.scene.add(this.tokMesh);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.sv = new THREE.Vector3(1, 1, 1); this.pv = new THREE.Vector3();
    this.tokT = 0;
  }
  updateTokens(dt) {
    const p = this.g.player; this.tokT += dt;
    this.tokens.forEach((t, i) => {
      if (!t.found && Math.hypot(t.x - p.x, t.z - p.z) < 2.6 && Math.abs((p.y || 0) - t.y) < 3) {
        t.found = true; this.tokensFound++;
        this.g.addMoney(250, `Sunstone ${this.tokensFound}/${this.tokens.length}`);
        this.g.fx.sparks(t.x, t.y + 1.2, t.z, 16);
        if (this.tokensFound === this.tokens.length) { this.g.addMoney(5000, 'Every Sunstone in Vesperra!'); this.g.hud.banner('ALL SUNSTONES', '+$5,000', 4, '#ffd23a'); }
      }
      this.e.set(0, this.tokT * 2 + i, 0); this.q.setFromEuler(this.e);
      this.pv.set(t.x, t.y + 1.2 + Math.sin(this.tokT * 2 + i) * 0.2, t.z);
      this.sv.setScalar(t.found ? 0 : 1);
      this.m4.compose(this.pv, this.q, this.sv); this.tokMesh.setMatrixAt(i, this.m4);
    });
    this.tokMesh.instanceMatrix.needsUpdate = true;
  }

  // -------------------------------------------------------- respray shops --
  buildGarages() {
    this.garages = [this.road(-380, 40), this.road(860, 260), this.road(-900, -500)].map(p => ({ ...p, cd: 0 }));
    for (const gr of this.garages) gr.b = this.g.beacons.add(gr.x, 0, gr.z, 3.5, 0x4be37a, 8);
  }
  updateGarages(dt) {
    const g = this.g, p = g.player;
    for (const gr of this.garages) {
      gr.cd -= dt;
      if (!p.car || gr.cd > 0 || Math.hypot(p.x - gr.x, p.z - gr.z) > 4.5) continue;
      gr.cd = 8;
      const v = p.car, cost = 250;
      if (g.money < cost) { g.hud.toast('Paint & Patch: a respray costs $250'); continue; }
      g.addMoney(-cost);
      v.hp = v.spec.hp; v.burn = 0;
      const M = g.traffic.meshes[v.type]; v.color = new THREE.Color().setHSL(Math.random(), 0.55, 0.45); M.im.setColorAt(v.idx, v.color); M.im.instanceColor.needsUpdate = true;
      const had = g.police.stars > 0; g.police.clear(true);
      g.hud.toast(`Paint &amp; Patch: car repaired and resprayed${had ? ' — <b style="color:#7fd8ff">the police lost you</b>' : ''} · −$250`, '#6be38a');
      g.sfx.cash();
    }
  }
}

// ------------------------------------------------------------------ jobs --
function makeDefs(M) {
  const g = M.g, P = M.P;
  const inCar = () => !!g.player.car;
  return [
    {
      name: 'Welcome Home', tag: 'Marlo Vey is back in Vesperra', reward: 500,
      intro: 'Marlo! You made it. Grab some wheels and come see me at the Basilica. Any wheels.',
      outro: 'Still the best driver this side of the bay. I have real work for you.',
      giver: () => P.start,
      steps: [
        { text: 'Steal a car: walk up to any car (<b>WASD</b>, <b>Shift</b> to run) and press <b>F</b>', update: () => inCar() ? 'next' : null },
        { text: () => g.police.stars > 0 ? 'The owner called the cops! <b>Lose the police</b>: get out of their sight until the stars stop flashing' : 'Drive to <b>Brisa</b> at the Basilica piazza', enter() { if (g.police.stars === 0) g.police.set(1); M.setMarker(P.brisa); },
          update: () => g.police.stars === 0 && M.atMarker(14) ? 'next' : (M.atMarker(99) && g.police.stars > 0 ? (g.hud.hint('Lose the police first'), null) : null) },
      ],
    },
    {
      name: 'Hot Cargo', tag: 'A crate from the Ironwharf docks', reward: 1500,
      intro: 'A crate is waiting at the Ironwharf docks. Bring it to my garage in Jacaranda Heights. Quick and clean.',
      outro: 'The crate is safe. You are worth every coin.',
      giver: () => P.brisa,
      steps: [
        { text: 'Get a car and drive to the <b>Ironwharf docks</b>', enter() { M.setMarker(P.docks); }, update: () => inCar() && M.atMarker(16) ? 'next' : null },
        { text: 'Harbour patrol spotted the pickup! <b>Lose the police</b> and get the crate to the <b>Jacaranda garage</b>', time: 210, timeoutMsg: 'The buyer left.',
          enter() { g.police.set(2); M.setMarker(P.garage); g.hud.toast('Crate loaded. Sirens in the docks!'); },
          update: () => !inCar() && g.player.speed > 0 ? null : (M.atMarker(14) ? (g.police.stars > 0 ? (g.hud.hint('Do not lead the police to the garage — lose them first'), null) : 'next') : null) },
      ],
    },
    {
      name: 'Rival Wheels', tag: 'Dario Fenn wants your job', reward: 2000,
      intro: 'Dario Fenn has been bragging that he is the fastest wheelman in town. His gold coupe is out on the streets. Wreck it.',
      outro: 'Dario is walking home tonight. Nobody will doubt you now.',
      giver: () => P.garage,
      cleanup() { if (M.target) { M.target.missionKeep = false; if (M.target.ctrl === 'mission') M.target.ctrl = 'phys'; M.target = null; } },
      steps: [
        { text: 'Find Dario\'s <b style="color:#ff4fd8">gold coupe</b> (pink square on the map) and <b>wreck it</b>', time: 240, timeoutMsg: 'Dario got away.',
          enter() { M.target = M.spawnCar('sport', g.player, 160, 320, { color: 0xd8b13a, hp: 120 }); if (M.target) M.target.flee = false; },
          update(dt) {
            const v = M.target; if (!v) return 'fail:Dario vanished.';
            if (v.hp <= 0 || v.wreck) return 'next';
            const d = Math.hypot(v.x - g.player.x, v.z - g.player.z);
            if (d < 70 && !v.flee) { v.flee = true; g.hud.toast('<b style="color:#ff4fd8">Dario:</b> You want a race? Catch me!', '#ff4fd8'); }
            if (d > 650) return 'fail:Dario got away.';
            M.autodrive(v, dt, v.flee, v.flee ? 30 : 13);
            return null;
          } },
      ],
    },
    {
      name: 'Sunset Run', tag: 'A street race to the lighthouse', reward: 2500,
      intro: 'Some rich kids race from the Strand to the lighthouse every evening. Beat their time and the prize is yours.',
      outro: 'New record on the Gull Span! The kids want your autograph.',
      giver: () => P.race,
      steps: (() => {
        const cps = [[900, 300], [1180, 40], [850, -320], [560, -150], [284, 120], [480, 556], [700, 640], [700, 830], [700, 1030]];
        const st = [{ text: 'Get in a car for the race', update: () => inCar() ? 'next' : null }];
        cps.forEach(([x, z], i) => {
          const pt = i >= 6 ? { x, z } : M.road(x, z);
          st.push({
            text: i === cps.length - 1 ? 'Final stretch! Cross the <b>Gull Span</b> to the <b>lighthouse</b>' : `Race checkpoint <b>${i + 1}/${cps.length}</b>`,
            time: i === 0 ? 40 : undefined, keepTimer: true, timeoutMsg: 'Too slow — the racers are gone.',
            enter() { M.setMarker(pt, 7, 0x60d8ff); if (i > 0) { M.timer = (M.timer || 0) + 5 + Math.hypot(pt.x - g.player.x, pt.z - g.player.z) / 25; g.sfx.pickup(); } if (i === 0) g.hud.toast('3… 2… 1… <b>GO!</b> Hit the blue checkpoints before the clock runs out.'); },
            update: () => M.atMarker() && inCar() ? 'next' : null,
          });
        });
        return st;
      })(),
    },
    {
      name: 'Last Light', tag: 'One last job before the sun goes down', reward: 10000,
      intro: 'The Sunspire Exchange moves its takings in an armoured truck tonight. Stop it, take the money, and meet me at the lighthouse. This is the big one.',
      outro: 'We did it, Marlo. Vesperra is ours. Enjoy the evening.',
      giver: () => P.spire,
      cleanup() { if (M.target) { M.target.missionKeep = false; if (M.target.ctrl === 'mission') M.target.ctrl = 'phys'; M.target = null; } },
      steps: [
        { text: 'Get a car, find the <b style="color:#ff4fd8">armoured truck</b> and <b>ram it</b> until it stops', time: 300, timeoutMsg: 'The truck reached the vault.',
          enter() { M.target = M.spawnCar('truck', g.player, 170, 330, { color: 0x3c4a3e, hp: 220, noExplode: true }); if (!M.target) return; M.target.flee = false; },
          update(dt) {
            const v = M.target; if (!v) return 'fail:No truck tonight.';
            if (v.hp <= 0) return 'next';
            const d = Math.hypot(v.x - g.player.x, v.z - g.player.z);
            if (d < 50 && !v.flee) { v.flee = true; g.police.set(1); g.hud.toast('The guards radioed for help!'); }
            if (d > 700) return 'fail:The truck got away.';
            M.autodrive(v, dt, v.flee, v.flee ? 20 : 11);
            return null;
          } },
        { text: 'The truck is disabled. <b>Grab the cash</b> from the back — on foot', enter() { const v = M.target; v.ctrl = 'phys'; M.setMarker({ x: v.x - Math.sin(v.heading) * (v.len / 2 + 2), z: v.z - Math.cos(v.heading) * (v.len / 2 + 2) }, 2.2, 0x9cff6a); },
          update: () => !g.player.car && M.atMarker() ? 'next' : null },
        { text: () => g.police.stars > 0 ? 'Every cop in Vesperra wants that money. <b>Escape</b>, then reach the <b>lighthouse on Gull Island</b>' : 'Bring the money to Brisa at the <b>lighthouse on Gull Island</b>',
          enter() { g.police.set(4); g.hud.toast('<b style="color:#ffd23a">$$$</b> Cash bags grabbed! The whole city is coming for you.'); M.setMarker(P.lighthouse, 6); },
          update: () => M.atMarker() && g.police.stars === 0 ? 'next' : (M.atMarker() ? (g.hud.hint('Shake off the police before you meet Brisa'), null) : null) },
      ],
    },
  ];
}
