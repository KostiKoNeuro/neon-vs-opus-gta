// Effects: smoke, fire, sparks and explosions (two point clouds), tyre marks,
// gunfire tracers, glowing mission beacons, and all game sounds (WebAudio).
import * as THREE from 'three';

function particleMaterial(additive) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute float aSize; attribute vec4 aCol; varying vec4 vCol; uniform float uScale;
      void main() { vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / max(0.5, -mv.z); }`,
    fragmentShader: `varying vec4 vCol; void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vCol.rgb, vCol.a * (1.0 - r) * (1.0 - r)); }`,
  });
}

class Cloud {
  constructor(scene, N, additive) {
    this.N = N; this.p = []; this.n = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.size = new THREE.BufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('aSize', this.size); g.setAttribute('aCol', this.col);
    g.setDrawRange(0, 0);
    this.mat = particleMaterial(additive);
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 6 : 5;
    scene.add(this.pts);
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, drag = 1, grav = 0) {
    if (this.p.length >= this.N) this.p.shift();
    this.p.push({ x, y, z, vx, vy, vz, t: 0, life, s0, s1, r, g, b, a, drag, grav });
  }
  update(dt) {
    const P = this.pos.array, S = this.size.array, C = this.col.array;
    let n = 0;
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i]; q.t += dt;
      if (q.t >= q.life) { this.p.splice(i, 1); continue; }
    }
    for (const q of this.p) {
      const k = Math.exp(-q.drag * dt);
      q.vx *= k; q.vz *= k; q.vy = q.vy * k - q.grav * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const u = q.t / q.life;
      P[n * 3] = q.x; P[n * 3 + 1] = q.y; P[n * 3 + 2] = q.z;
      S[n] = q.s0 + (q.s1 - q.s0) * u;
      C[n * 4] = q.r; C[n * 4 + 1] = q.g; C[n * 4 + 2] = q.b; C[n * 4 + 3] = q.a * (1 - u) * Math.min(1, q.t * 8);
      n++;
    }
    this.pts.geometry.setDrawRange(0, n);
    this.pos.needsUpdate = true; this.size.needsUpdate = true; this.col.needsUpdate = true;
  }
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.smoke = new Cloud(scene, 700, false);
    this.fire = new Cloud(scene, 500, true);
    // tyre marks: ring buffer of dark quads
    this.skidN = 700; this.skidI = 0;
    this.skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), this.skidN);
    this.skids.frustumCulled = false; this.skids.count = 0; this.skids.renderOrder = 2;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.skidN; i++) this.skids.setMatrixAt(i, zero);
    scene.add(this.skids);
    // tracers (line segments)
    this.trN = 24;
    const tg = new THREE.BufferGeometry(); this.trPos = new THREE.BufferAttribute(new Float32Array(this.trN * 6), 3).setUsage(THREE.DynamicDrawUsage);
    tg.setAttribute('position', this.trPos); tg.setDrawRange(0, 0);
    this.tracers = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.tracers.frustumCulled = false; scene.add(this.tracers);
    this.tr = [];
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
  }
  setScale(h) { this.smoke.mat.uniforms.uScale.value = h * 0.6; this.fire.mat.uniforms.uScale.value = h * 0.6; }
  skid(x, y, z, heading, len) {
    this.q.setFromAxisAngle(this.up, heading); this.v.set(x, y + 0.03, z); this.s.set(0.32, 1, len);
    this.m4.compose(this.v, this.q, this.s); this.skids.setMatrixAt(this.skidI, this.m4);
    this.skidI = (this.skidI + 1) % this.skidN; this.skids.count = Math.max(this.skids.count, this.skidI === 0 ? this.skidN : this.skidI);
    this.skids.instanceMatrix.needsUpdate = true;
  }
  carSmoke(x, y, z, hp, dt) {
    if (hp > 45) return;
    const heavy = hp < 20;
    if (Math.random() < dt * (heavy ? 30 : 12)) this.smoke.add(x, y, z, (Math.random() - 0.5) * 0.6, 1.6 + Math.random(), (Math.random() - 0.5) * 0.6, 2.2, 0.6, 2.6, heavy ? 0.12 : 0.55, heavy ? 0.11 : 0.55, heavy ? 0.1 : 0.55, 0.55);
    if (hp <= 0 && Math.random() < dt * 40) this.fire.add(x + (Math.random() - 0.5), y, z + (Math.random() - 0.5), 0, 2.5 + Math.random() * 2, 0, 0.5, 1.0, 0.3, 1, 0.45, 0.1, 0.9);
  }
  explosion(x, y, z) {
    for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, u = Math.random() * 2 - 0.4, s = 4 + Math.random() * 12; this.fire.add(x, y + 1, z, Math.cos(a) * s, u * s * 0.7 + 3, Math.sin(a) * s, 0.5 + Math.random() * 0.6, 2.5, 1, 1, 0.55 + Math.random() * 0.3, 0.15, 1, 2.5); }
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, s = 2 + Math.random() * 5; this.smoke.add(x, y + 1.5, z, Math.cos(a) * s, 2 + Math.random() * 4, Math.sin(a) * s, 3 + Math.random() * 2, 2, 7, 0.1, 0.09, 0.08, 0.7, 1.2); }
  }
  sparks(x, y, z, n = 10) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 3 + Math.random() * 6; this.fire.add(x, y, z, Math.cos(a) * s, 2 + Math.random() * 4, Math.sin(a) * s, 0.35, 0.25, 0.05, 1, 0.8, 0.4, 1, 1, 14); } }
  dust(x, y, z) { this.smoke.add(x, y + 0.2, z, (Math.random() - 0.5) * 1.5, 0.5 + Math.random(), (Math.random() - 0.5) * 1.5, 1.2, 0.5, 2.2, 0.75, 0.72, 0.68, 0.35, 1.5); }
  tracer(x0, y0, z0, x1, y1, z1) { this.tr.push({ a: [x0, y0, z0], b: [x1, y1, z1], t: 0.06 }); this.fire.add(x0, y0, z0, 0, 0, 0, 0.06, 0.7, 0.3, 1, 0.85, 0.4, 1); }
  update(dt) {
    this.smoke.update(dt); this.fire.update(dt);
    const P = this.trPos.array; let n = 0;
    for (let i = this.tr.length - 1; i >= 0; i--) { this.tr[i].t -= dt; if (this.tr[i].t <= 0) this.tr.splice(i, 1); }
    for (const t of this.tr.slice(-this.trN)) { P.set(t.a, n * 6); P.set(t.b, n * 6 + 3); n++; }
    this.tracers.geometry.setDrawRange(0, n * 2); this.trPos.needsUpdate = true;
  }
}

// glowing column + ground ring used for mission markers and garages
export class Beacons {
  constructor(scene) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 64; const m = c.getContext('2d');
    const g = m.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)'); m.fillStyle = g; m.fillRect(0, 0, 4, 64);
    this.tex = new THREE.CanvasTexture(c);
    this.geo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0);
    this.ringGeo = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
    this.scene = scene; this.list = [];
  }
  add(x, y, z, r, color, h = 30) {
    const mat = new THREE.MeshBasicMaterial({ color, map: this.tex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const col = new THREE.Mesh(this.geo, mat); col.scale.set(r, h, r); col.position.set(x, y, z);
    const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.position.set(x, y + 0.08, z); ring.scale.setScalar(r);
    const grp = new THREE.Group(); grp.add(col); grp.add(ring); grp.renderOrder = 7; col.renderOrder = 7; ring.renderOrder = 7;
    this.scene.add(grp);
    const b = { grp, col, ring, x, y, z, r, t: Math.random() * 6 };
    this.list.push(b);
    return b;
  }
  remove(b) { if (!b) return; this.scene.remove(b.grp); b.col.material.dispose(); b.ring.material.dispose(); const i = this.list.indexOf(b); if (i >= 0) this.list.splice(i, 1); }
  update(dt) { for (const b of this.list) { b.t += dt; const k = 1 + 0.08 * Math.sin(b.t * 3); b.ring.scale.setScalar(b.r * k); b.col.material.opacity = 0.42 + 0.12 * Math.sin(b.t * 2); } }
}

// ------------------------------------------------------------------- audio --
export class SFX {
  constructor(amb) { this.amb = amb; this.ok = false; }
  init() {
    if (this.ok || !this.amb || !this.amb.ctx) return this.ok;
    const ctx = this.ctx = this.amb.ctx;
    this.out = ctx.createGain(); this.out.gain.value = 0.9; this.out.connect(this.amb.master);
    const len = ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // engine: two detuned saws through a lowpass
    this.eng = ctx.createGain(); this.eng.gain.value = 0;
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 600;
    this.o1 = ctx.createOscillator(); this.o1.type = 'sawtooth'; this.o2 = ctx.createOscillator(); this.o2.type = 'square';
    this.o1.connect(this.engF); this.o2.connect(this.engF); this.engF.connect(this.eng); this.eng.connect(this.out);
    this.o1.start(); this.o2.start();
    // tyre squeal: band-passed noise
    const sq = ctx.createBufferSource(); sq.buffer = buf; sq.loop = true;
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1900; sf.Q.value = 4;
    this.sq = ctx.createGain(); this.sq.gain.value = 0; sq.connect(sf); sf.connect(this.sq); this.sq.connect(this.out); sq.start();
    // siren: triangle wailing
    this.sir = ctx.createGain(); this.sir.gain.value = 0;
    this.so = ctx.createOscillator(); this.so.type = 'triangle'; this.so.frequency.value = 900;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.55; lg.gain.value = 330; lfo.connect(lg); lg.connect(this.so.frequency); lfo.start();
    this.so.connect(this.sir); this.sir.connect(this.out); this.so.start();
    // helicopter thump
    const hs = ctx.createBufferSource(); hs.buffer = buf; hs.loop = true;
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 220;
    this.heli = ctx.createGain(); this.heli.gain.value = 0;
    const am = ctx.createGain(); am.gain.value = 0.5; const hl = ctx.createOscillator(); hl.frequency.value = 13; const hlg = ctx.createGain(); hlg.gain.value = 0.5; hl.connect(hlg); hlg.connect(am.gain); hl.start();
    hs.connect(hf); hf.connect(am); am.connect(this.heli); this.heli.connect(this.out); hs.start();
    this.ok = true;
    return true;
  }
  burst(dur, freq, gain, type = 'lowpass', q = 0.8) {
    if (!this.init()) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  tone(freqs, dur, gain = 0.12, type = 'triangle', gap = 0.09) {
    if (!this.init()) return;
    const ctx = this.ctx, t = ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
      const t0 = t + i * gap; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(this.out); o.start(t0); o.stop(t0 + dur + 0.05);
    });
  }
  crash(k) { this.burst(0.25 + k * 0.35, 500 + k * 600, Math.min(0.9, 0.15 + k * 0.6)); if (k > 0.5) this.tone([90, 70], 0.3, 0.2 * k, 'square', 0.04); }
  punch() { this.burst(0.12, 300, 0.5); }
  shot() { this.burst(0.18, 2600, 0.45, 'highpass', 0.5); this.burst(0.25, 400, 0.4); }
  boom() { this.burst(1.6, 260, 1.0); this.burst(0.6, 1200, 0.5); }
  pickup() { this.tone([880, 1320], 0.25, 0.1, 'sine', 0.07); }
  cash() { this.tone([660, 990, 1320], 0.3, 0.1, 'triangle', 0.06); }
  pass() { this.tone([392, 494, 587, 784, 988], 0.6, 0.12, 'triangle', 0.12); }
  fail() { this.tone([330, 262, 196], 0.7, 0.13, 'sawtooth', 0.22); }
  star() { this.tone([520, 390], 0.35, 0.09, 'square', 0.1); }
  door() { this.burst(0.1, 900, 0.3, 'bandpass', 2); }
  // per frame: engine rpm (0..1) and throttle, squeal 0..1, siren 0..1, heli 0..1
  loop(eng, thr, squeal, siren, heli) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    const off = eng < 0; eng = Math.max(0, eng);
    const f = 38 + eng * 150;
    this.o1.frequency.setTargetAtTime(f, t, 0.05); this.o2.frequency.setTargetAtTime(f * 0.501, t, 0.05);
    this.engF.frequency.setTargetAtTime(300 + eng * 900 + thr * 500, t, 0.08);
    this.eng.gain.setTargetAtTime(off ? 0 : 0.05 + thr * 0.05, t, 0.08);
    this.sq.gain.setTargetAtTime(squeal * 0.12, t, 0.05);
    this.sir.gain.setTargetAtTime(siren * 0.06, t, 0.2);
    this.heli.gain.setTargetAtTime(heli * 0.5, t, 0.3);
  }
}
