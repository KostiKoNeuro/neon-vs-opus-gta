// Stage 6: the launch trailer, directed and played in the engine.
// - The picture runs on the soundtrack's clock (one pre-rendered buffer), so
//   every cut lands on the music and every playback is the same.
// - Hero, police and stunt cars are driven by keyframed paths (pure functions
//   of time); the camera is directed per shot. The living city around them
//   runs on fixed 1/60 s steps with a seeded random source, reset at start.
import * as THREE from 'three';
import { initPhys } from './physics.js';
import { renderScore, LENGTH } from './score.js';
import { t as tr, getLang } from './i18n.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- paths --
// a smooth (Catmull-Rom) road path through control points, sampled by length
class Path {
  constructor(pts) {
    const X = [], Z = [];
    const P = [pts[0], ...pts, pts[pts.length - 1]];
    for (let i = 1; i < P.length - 2; i++) {
      const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
      const n = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.5));
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        X.push(f(p0[0], p1[0], p2[0], p3[0])); Z.push(f(p0[1], p1[1], p2[1], p3[1]));
      }
    }
    X.push(pts[pts.length - 1][0]); Z.push(pts[pts.length - 1][1]);
    const S = [0]; for (let i = 1; i < X.length; i++) S.push(S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]));
    this.X = X; this.Z = Z; this.S = S; this.L = S[S.length - 1];
    // heading per sample and a smoothed turn rate (for drift slip)
    this.H = X.map((_, i) => { const j = Math.min(i + 1, X.length - 1), k = Math.max(0, j - 1); return Math.atan2(X[j] - X[k], Z[j] - Z[k]); });
    const C = this.H.map((h, i) => i ? wrap(h - this.H[i - 1]) / Math.max(1e-3, S[i] - S[i - 1]) : 0);
    this.C = C.map((_, i) => { let s = 0, w = 0; for (let k = -14; k <= 6; k++) { const j = clamp(i + k, 0, C.length - 1); s += C[j]; w++; } return s / w; });
  }
  at(s, lat = 0) {
    s = clamp(s, 0, this.L);
    let lo = 0, hi = this.S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.S[m] <= s) lo = m; else hi = m; }
    const k = (s - this.S[lo]) / Math.max(1e-6, this.S[hi] - this.S[lo]);
    const h = this.H[lo] + wrap(this.H[hi] - this.H[lo]) * k;
    const x = lerp(this.X[lo], this.X[hi], k), z = lerp(this.Z[lo], this.Z[hi], k);
    // lateral offset to the right of travel
    return { x: x - Math.cos(h) * lat, z: z + Math.sin(h) * lat, h, c: lerp(this.C[lo], this.C[hi], k) };
  }
}
// distance travelled at time t for a piecewise-linear speed profile [[t, v], ...]
function profile(keys) { return (t) => { let s = 0; for (let i = 0; i < keys.length; i++) { const [t0, v0] = keys[i], [t1, v1] = keys[i + 1] || [1e9, v0]; if (t <= t0) break; const te = Math.min(t, t1); const ve = v0 + (v1 - v0) * (te - t0) / (t1 - t0 || 1); s += (v0 + ve) / 2 * (te - t0); } return s; }; }

// lanes (traffic keeps right: heading +z drives at x - 2.5, heading +x at z + 2.5)
const SHOTS = (T) => {
  const P = {};
  P.arrive = new Path([[283, 56], [283, -220]]);
  P.marina = new Path([[296, 292.5], [520, 292.5]]);
  P.drift = new Path([[630, 292.5], [668, 292.5], [686, 294.5], [695, 302], [697.5, 318], [697.5, 360], [697.5, 440]]);
  P.nitro = new Path([[1150, 287.5], [900, 287.5]]);
  P.chase = new Path([[697.5, -600], [697.5, -300]]);
  P.pass = new Path([[697.5, -240], [697.5, -120]]);
  P.crash = new Path([[697.5, -170], [697.5, -150], [702.5, -134], [702.5, -116], [697.5, -100], [697.5, 0]]);
  P.copCrash = new Path([[692.5, -170], [692.5, -40]]);
  P.beach = new Path([[250, 612], [460, 612]]);
  P.cones = new Path([[-50, 292.5], [120, 292.5]]);
  P.lowg = new Path([[180, -118], [330, -118]]);
  P.bridge = new Path([[697.5, 540], [697.5, 1000]]);
  const sx = (keys) => profile(keys);
  return [
    // ---- ACT 1: the long evening
    { t0: 0, t1: 4, hour: 17.55, cam: (k) => ({ p: [lerp(1150, 860, ease(k)), lerp(150, 105, k), lerp(1520, 1190, ease(k))], l: [lerp(320, 260, k), lerp(30, 55, k), lerp(-20, -90, k)], fov: 50 }) },
    { t0: 4, t1: 8, hour: 17.62, cam: (k) => ({ p: [lerp(262, 248, ease(k)), lerp(3.2, 6, k), lerp(626, 650, ease(k))], l: [200, lerp(30, 36, k), 740], fov: 50 }) },
    { t0: 8, t1: 12, hour: 17.7, cam: (k) => ({ p: [lerp(268, 262, k), lerp(2.2, 34, ease(k)), lerp(-38, -30, k)], l: [225, lerp(14, 210, ease(k)), -120], fov: 58 }) },
    { t0: 12, t1: 16, hour: 17.78, hero: { path: P.arrive, s: sx([[0, 14], [4, 34]]) },
      cam: (k, lt) => { const c = T.hero; return { p: [291.6, 0.62, 30], l: [lerp(c.x, 288, 0) * 0 + c.x, 0.9, c.z], lag: 6, fov: 62 }; } },
    // ---- ACT 2: on the road
    { t0: 16, t1: 20, hour: 17.9, hero: { path: P.marina, s: sx([[0, 30], [4, 33]]) },
      cam: (k) => T.rel(T.hero, lerp(8.8, 3.2, ease(k)), lerp(-3.4, -5.6, k), lerp(1.0, 1.5, k), 0, 0.7, -0.5, 60) },
    { t0: 20, t1: 24, hour: 18.0, hero: { path: P.drift, s: sx([[0, 25], [2.6, 21], [4, 27]]), drift: 34 },
      cam: (k) => ({ p: [lerp(716, 711, k), lerp(3.2, 2.4, k), lerp(277.5, 280, k)], l: [T.hero.x, 0.8, T.hero.z], lag: 5, fov: 58 }) },
    { t0: 24, t1: 28, hour: [18.45, 21.25], cam: (k) => { const a = lerp(-0.25, 0.12, k); return { p: [300 + Math.sin(a) * 820, lerp(340, 300, k), 40 + Math.cos(a) * 820], l: [300, 30, -60], fov: 50 }; } },
    { t0: 28, t1: 30, hour: 21.6, hero: { path: P.nitro, s: sx([[0, 40], [2, 52]]), nitro: true }, speedFx: 1,
      cam: (k) => T.rel(T.hero, -6.4, 1.7, 0.95, 10, 0.9, 0, 80) },
    // ---- the hush: one beat of black, then a light bar in the dark
    { t0: 30, t1: 31, hour: 21.9, black: true, cam: () => ({ p: [600, 3, -170], l: [620, 2, -172], fov: 40 }) },
    { t0: 31, t1: 32, hour: 21.9, cop0: { still: [612, -182.5, Math.PI / 2] },
      cam: (k) => ({ p: [lerp(613.6, 613.1, k), lerp(1.95, 1.85, k), lerp(-179.6, -180.3, k)], l: [612.2, 1.45, -182.5], fov: 40 }) },
    // ---- ACT 3: the chase
    { t0: 32, t1: 36, hour: 22.2, hero: { path: P.chase, s: sx([[0, 38], [4, 39]]) }, cops: { path: P.chase, gaps: [14, 27, 41], lat: [-5, 0, -5] }, heli: true,
      cam: (k) => T.rel(T.hero, lerp(9, 6.5, ease(k)), lerp(2.2, -1.6, k), lerp(1.3, 1.0, k), -16, 0.9, -1, 64) },
    { t0: 36, t1: 38, hour: 22.25, hero: { path: P.chase, s: (lt) => 153 + lt * 39 }, cops: { path: P.chase, gaps: [14, 27, 41], lat: [-5, 0, -5] }, heli: true, heliCam: true },
    { t0: 38, t1: 40, hour: 22.3, hero: { path: P.pass, s: sx([[0, 40]]) }, cops: { path: P.pass, gaps: [14, 26, 38], lat: [-5, 0, -5] },
      cam: () => ({ p: [703.4, 0.55, -200], l: [T.hero.x * 0.0 + 699, 1.6, Math.min(-206, T.hero.z)], lag: 9, fov: 58 }) },
    { t0: 40, t1: 44, hour: 22.35, hero: { path: P.crash, s: (lt) => 16 + lt * 40 }, cops: { path: P.copCrash, gaps: [14], lat: [0] }, crash: true,
      cam: (k) => ({ p: [lerp(708.2, 708.8, k), lerp(1.15, 1.6, k), lerp(-111, -109, k)], l: [lerp(697, 695, k), 1.3, -125], fov: 60 }) },
    { t0: 44, t1: 48, hour: 22.55, jump: { path: P.beach, x0: 278.5, v: 32 }, slow: true },
    { t0: 48, t1: 50, hour: 22.55, jump: { path: P.beach, x0: 278.5, v: 32, tau0: 2.34 },
      cam: (k) => ({ p: [lerp(362, 366, k), 0.9, 603.5], l: [T.hero.x, T.hero.y + 0.8, T.hero.z], lag: 8, fov: 60 }) },
    // ---- ACT 4: free mode
    { t0: 50, t1: 53, hour: 12.6, hero: { path: P.cones, s: sx([[0, 28]]) }, cones: { x: 2 },
      cam: (k) => ({ p: [lerp(9.5, 11, k), 0.65, 299.6], l: [lerp(-1, 6, ease(k)), 0.9, 292.5], fov: 60 }) },
    { t0: 53, t1: 56, hour: 12.7, lowg: { path: P.lowg, x0: 190, v: 30 },
      cam: (k) => ({ p: [lerp(252, 258, k), 0.9, lerp(-95, -93, k)], l: [T.hero.x, T.hero.y + 1, T.hero.z], lag: 6, fov: 72 }) },
    { t0: 56, t1: 60, hour: 12.8, carousel: { x: 280, z: 290 },
      cam: (k) => { const a = lerp(0.6, 2.4, k); return { p: [280 + Math.sin(a) * 10.5, 2.3, 290 + Math.cos(a) * 10.5], l: [280, 1.0, 290], fov: 54 }; } },
    // ---- FINALE
    { t0: 60, t1: 66, hour: 18.15, hero: { path: P.bridge, s: sx([[0, 27]]), deck: true },
      cam: (k) => { const c = T.hero; const e = ease(k); return { p: [c.x - 2.5 + e * 5, c.y + lerp(1.3, 15, e), c.z - lerp(7, 24, e)], l: [c.x + e * 1.5, c.y + lerp(0.9, 5, e), c.z + lerp(8, 48, e)], fov: 62 }; } },
    { t0: 66, t1: LENGTH, hour: 18.2, hero: { path: P.bridge, s: (lt) => 162 + lt * 27, deck: true }, logo: true,
      cam: (k) => { const c = T.hero; return { p: [c.x + 2.5 - k * 4, c.y + 15 + k * 14, c.z - 24 - k * 10], l: [c.x + 1.5, c.y + 5 + k * 10, c.z + 48 + k * 90], fov: 62 }; } },
  ];
};

const CARDS = [
  { t0: 0.6, t1: 3.7, k: 'tr.c0', kick: 'tr.c0k', big: true },
  { t0: 4.6, t1: 7.7, k: 'tr.c1' },
  { t0: 12.4, t1: 15.7, k: 'tr.c2', pos: 'high' },
  { t0: 24.4, t1: 27.7, k: 'tr.c3' },
  { t0: 30.05, t1: 30.98, k: 'tr.c4', black: true },
  { t0: 44.3, t1: 47.7, k: 'tr.c5', pos: 'low' },
  { t0: 50.1, t1: 52.9, k: 'tr.c6', pos: 'high' },
  { t0: 61.0, t1: 65.5, k: 'tr.c7', pos: 'high' },
];

const CSS = `
#tr-root { position: fixed; inset: 0; z-index: 20; pointer-events: none; display: none; font-family: Georgia, "Times New Roman", serif; color: #fff7ec; }
#tr-root.on { display: block; }
#tr-root .bar { position: absolute; left: 0; right: 0; height: 11.5vh; background: #000; transition: height .6s; }
#tr-root .bar.t { top: 0; } #tr-root .bar.b { bottom: 0; }
#tr-root .blk { position: absolute; inset: 0; background: #000; opacity: 1; }
#tr-root .card { position: absolute; left: 0; right: 0; top: 50%; transform: translateY(-50%); text-align: center; opacity: 0; }
#tr-root .card .l { font-size: clamp(26px, 3.6vw, 64px); letter-spacing: .14em; text-transform: uppercase; text-shadow: 0 4px 30px rgba(0,0,0,.85), 0 0 2px rgba(0,0,0,.6); padding: 0 6vw; }
#tr-root .card .k { font-size: clamp(12px, 1.1vw, 20px); letter-spacing: .6em; margin-right: -.6em; opacity: .85; margin-bottom: 1.2vh; font-family: "Segoe UI", system-ui, sans-serif; text-shadow: 0 2px 12px #000; }
#tr-root .card.big .l { font-size: clamp(40px, 6.4vw, 120px); letter-spacing: .26em; margin-right: -.26em; }
#tr-root .logo { position: absolute; left: 0; right: 0; top: 50%; transform: translateY(-58%); text-align: center; opacity: 0; }
#tr-root .logo .n { font-size: clamp(54px, 9.5vw, 190px); letter-spacing: .12em; margin-right: -.12em; line-height: 1;
  background: linear-gradient(180deg, #fff4dc 10%, #ffb36b 55%, #ff5e62 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 6px 30px rgba(120,20,40,.8)); }
body.lang-ru #tr-root .logo .n { font-size: clamp(40px, 6.8vw, 140px); letter-spacing: .08em; margin-right: -.08em; }
#tr-root .logo .s { font-style: italic; font-size: clamp(16px, 1.7vw, 32px); margin-top: 1.4vh; letter-spacing: .08em; text-shadow: 0 2px 14px #000; }
#tr-root .logo .f { font-family: "Segoe UI", system-ui, sans-serif; font-size: clamp(11px, 1.05vw, 19px); letter-spacing: .35em; margin-top: 4.5vh; opacity: .9; text-transform: uppercase; text-shadow: 0 2px 10px #000; }
#tr-root .logo .f b { display: inline-block; margin-top: 1.6vh; font-weight: 600; letter-spacing: .3em; padding: .55em 1.6em; border: 1px solid rgba(255,220,180,.65); border-radius: 999px; background: rgba(255,120,80,.22); }
#tr-root .flash { position: absolute; inset: 0; background: #fff; opacity: 0; }
#tr-root .skip { position: absolute; right: 2vw; bottom: 3.2vh; font: 12px "Segoe UI", sans-serif; letter-spacing: .2em; opacity: .0; transition: opacity 1s; }
#tr-root .go { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; flex-direction: column; background: #000; pointer-events: auto; cursor: pointer; font-family: "Segoe UI", sans-serif; letter-spacing: .3em; }
#tr-root .go b { font-family: Georgia, serif; font-weight: 400; font-size: 54px; letter-spacing: .2em; margin-bottom: 18px; }
#tr-root .go span { border: 1px solid rgba(255,220,180,.6); border-radius: 999px; padding: 12px 30px; background: rgba(255,120,80,.25); }
#tr-root .load { position: absolute; left: 0; right: 0; bottom: 45%; text-align: center; font: 13px "Segoe UI", sans-serif; letter-spacing: .4em; opacity: .6; }
`;

export class Trailer {
  constructor(game) {
    this.g = game; this.active = false; this.buf = null;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const d = document.createElement('div'); d.id = 'tr-root';
    d.innerHTML = `<div class="blk"></div><div class="bar t"></div><div class="bar b"></div><div class="card"><div class="k"></div><div class="l"></div></div>
      <div class="logo"><div class="n"></div><div class="s"></div><div class="f"></div></div><div class="flash"></div><div class="skip"></div><div class="load"></div><div class="go"><b></b><span></span></div>`;
    document.body.appendChild(d);
    this.el = d; this.$ = (s) => d.querySelector(s);
    this.T = { hero: { x: 0, y: 0, z: 0, h: 0 }, rel: this.rel.bind(this) };
    this.shots = SHOTS(this.T);
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.lookS = new THREE.Vector3();
    // snapshot of the crowd so every playback starts from the same city
    this.peopleSnap = game.people.list.map(w => ({ ...w }));
    this.trafficTime = game.traffic.time;
    // render the soundtrack in the background once the city is up
    setTimeout(() => this.prepare(), 2500);
  }
  prepare() {
    if (!this.bufP) this.bufP = renderScore().then(b => { this.buf = b; return b; }).catch(e => { console.warn('trailer score failed:', e.message); return null; });
    return this.bufP;
  }

  // ------------------------------------------------------------ control --
  async start() {
    const g = this.g;
    if (this.active || this.starting) return;
    this.starting = true;
    this.el.classList.add('on'); this.$('.blk').style.opacity = 1;
    this.$('.load').textContent = '';
    g.menus.t.classList.remove('on'); g.menus.p.classList.remove('on');
    document.getElementById('hud').style.visibility = 'hidden'; g.hud.show(false);
    if (!this.buf) { this.$('.load').textContent = '· · ·'; await this.prepare(); }
    this.$('.load').textContent = '';
    if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC(); }
    try { await Promise.race([this.ctx.resume(), new Promise(r => setTimeout(r, 400))]); } catch (_) { /* ignore */ }
    if (this.ctx.state !== 'running') {
      // autoplay blocked (opened by URL without a click): ask for one click
      const go = this.$('.go'); go.querySelector('b').textContent = tr('title.name'); go.querySelector('span').textContent = '▶ ' + tr('tr.play');
      go.style.display = 'flex';
      await new Promise(r => go.addEventListener('click', r, { once: true }));
      go.style.display = 'none';
      await this.ctx.resume();
    }
    this.starting = false;
    this.begin();
  }
  begin() {
    const g = this.g, V = g.V, tr0 = g.traffic;
    this.active = true; g.state = 'trailer';
    // deterministic world
    this.rand0 = Math.random; Math.random = mulberry32(20261125);
    this.sfx0 = g.sfx; const noop = () => {}; g.sfx = new Proxy({}, { get: () => noop });
    if (V.audio && V.audio.master) { this.amb0 = V.audio.on; V.audio.master.gain.value = 0; }
    for (const v of tr0.vehicles) { if (v.ctrl) tr0.release(v); else if (v.active) tr0.deactivate(v); v.reserved = !!v.T.special; v.siren = false; v.tintK = 1; }
    tr0.time = this.trafficTime; tr0.rng && (tr0.rng.r = mulberry32(99));
    g.people.list.forEach((w, i) => Object.assign(w, this.peopleSnap[i]));
    g.people.rng && (g.people.rng.r = mulberry32(777)); g.people.time = 0; g.people.near = null;
    g.police.clear(true); const H = g.police.heli; H.on = false; H.mesh.visible = false; H.cone.visible = false; H.spot.visible = false;
    g.player.car = null; g.fig.visible = false;
    g.tod.paused = true;
    g.ctl.locked = true; g.ctl.mode = 'game'; g.ctl.orbit && (g.ctl.orbit.enabled = false);
    if (document.pointerLockElement) document.exitPointerLock();
    g.setQuality(2);
    this.claimCars();
    this.fixedT = undefined; this.simT = 0; this.shotI = -1; this.cardI = -1; this.ev = {}; this.carK = -1; this.shake = 0; this.lastT = undefined; this.logoSet = false; this.jumpState = null;
    this.$('.blk').style.opacity = 0;
    this.$('.skip').textContent = tr('tr.skip'); this.$('.skip').style.opacity = 0.55; setTimeout(() => { this.$('.skip').style.opacity = 0; }, 3500);
    this.src = this.ctx.createBufferSource(); this.src.buffer = this.buf; this.src.connect(this.ctx.destination);
    this.t0 = this.ctx.currentTime + 0.12; this.src.start(this.t0);
    this.step(0);
  }
  stop() {
    if (!this.active) return;
    const g = this.g, tr0 = g.traffic;
    this.active = false;
    try { this.src.stop(); } catch (_) { /* already */ }
    Math.random = this.rand0; g.sfx = this.sfx0;
    if (g.V.audio && g.V.audio.master) g.V.audio.master.gain.value = g.V.audio.on ? 0.5 : 0;
    for (const v of this.cars) if (v.ctrl === 'trailer' || v.ctrl === 'phys' || v.ctrl === 'wreck') tr0.release(v); else { v.reserved = !!v.T.special; }
    const H = g.police.heli; H.on = false; H.mesh.visible = false; H.cone.visible = false; H.spot.visible = false;
    g.police.stars = 0;
    this.el.classList.remove('on'); this.$('.card').style.opacity = 0; this.$('.logo').style.opacity = 0;
    document.getElementById('hud').style.visibility = '';
    g.tod.paused = false;
    if (g.V.post) g.V.post.grade.uniforms.uSpeed.value = 0;
    g.backToTitle();
  }
  claimCars() {
    const tr0 = this.g.traffic, used = new Set();
    const grab = (type, color) => {
      const v = tr0.vehicles.find(c => c.type === type && !used.has(c) && !c.active);
      used.add(v); tr0.claim(v, 'trailer'); initPhys(v); v.active = false; v.reserved = true; v.hp = null; v.wreck = false; v.burn = 0; v.invuln = true; v.roll = 0; v.pitch = 0;
      if (color !== undefined) v.color = new THREE.Color(color);
      return v;
    };
    this.hero = grab('sport', 0xc8121e);
    this.cops = [grab('police'), grab('police'), grab('police'), grab('police')];
    this.bus = grab('bus');
    this.carousel = ['race', 'bus', 'police', 'taxi', 'luxury', 'truck', 'van', 'sport'].map((t, i) => grab(t, i === 7 ? 0xffb21e : i === 0 ? 0x18b7c9 : undefined));
    this.cars = [this.hero, ...this.cops, this.bus, ...this.carousel];
  }
  // camera relative to a car: forward f, right r, up u; look ahead la (forward), lu (up), lr (right)
  rel(c, f, r, u, la, lu, lr, fov) {
    const s = Math.sin(c.h), co = Math.cos(c.h), rx = -co, rz = s;
    return { p: [c.x + s * f + rx * r, c.y + u, c.z + co * f + rz * r], l: [c.x + s * la + rx * lr, c.y + lu, c.z + co * la + rz * lr], fov };
  }

  // jump to a moment (for checking shots); the world is not re-simulated
  seek(t) {
    if (!this.active) return;
    try { this.src.stop(); } catch (_) { /* */ }
    this.src = this.ctx.createBufferSource(); this.src.buffer = this.buf; this.src.connect(this.ctx.destination);
    const now = this.ctx.currentTime; this.src.start(now, t); this.t0 = now - t; this.simT = t; this.lookInit = false;
  }
  // ------------------------------------------------------------- clock --
  // debug: freeze the picture at time t (for checking shots frame by frame)
  inspect(t) { if (!this.active) return; try { this.src.stop(); } catch (_) { /* */ } this.fixedT = t; this.simT = Math.max(0, t - 0.6); this.shotI = -1; this.lookInit = false; }
  clock() { if (this.fixedT !== undefined) return this.fixedT; return this.ctx ? this.ctx.currentTime - this.t0 : 0; }
  // called from the main loop instead of the normal frame update
  frame(stepWorld) {
    const t = clamp(this.clock(), 0, LENGTH + 1);
    let n = 0;
    while (this.simT + 1 / 60 <= t && n < 4) { this.simT += 1 / 60; n++; this.step(1 / 60); stepWorld(1 / 60, this.simT); }
    if (this.simT + 1 / 60 <= t) this.simT = t;   // far behind: skip ahead instead of spiralling
    this.pose(Math.max(this.simT, Math.min(t, this.simT + 1 / 60)));
    const cam = this.g.camera, trf = this.g.traffic; cam.updateMatrixWorld(); trf.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); trf.frustum.setFromProjectionMatrix(trf.pm);
    trf.render(this.g.tod, cam);
    if (t >= LENGTH - 0.05) this.stop();
  }
  shotAt(t) { let i = 0; while (i < this.shots.length - 1 && t >= this.shots[i].t1) i++; return i; }

  // fixed-step world events (physics, effects, props, the crash, the cones…)
  step(h) {
    const g = this.g, t = this.simT, i = this.shotAt(t), S = this.shots[i], lt = t - S.t0;
    if (i !== this.shotI) this.enterShot(i);
    if (Array.isArray(S.hour)) g.tod.setHour(lerp(S.hour[0], S.hour[1], ease(clamp(lt / (S.t1 - S.t0), 0, 1))));
    this.pose(t, true);
    const hero = this.hero, H = this.T.hero;
    // drift: tyre marks and smoke
    if (S.hero && S.hero.drift && Math.abs(H.slip) > 0.18) {
      const s = Math.sin(hero.heading), c = Math.cos(hero.heading);
      for (const side of [-1, 1]) { const x = hero.x - s * hero.len * 0.32 + c * side * (hero.wid / 2 - 0.25), z = hero.z - c * hero.len * 0.32 - s * side * (hero.wid / 2 - 0.25); g.fx.skid(x, hero.y, z, hero.heading, 0.6); if (Math.random() < 0.6) g.fx.dust(x, hero.y, z); }
    }
    if (S.hero && S.hero.nitro && Math.random() < 0.9) { const s = Math.sin(hero.heading), c = Math.cos(hero.heading); g.fx.fire.add(hero.x - s * hero.len * 0.5, hero.y + 0.45, hero.z - c * hero.len * 0.5, -hero.vx * 0.2 - s * 5, 0.3, -hero.vz * 0.2 - c * 5, 0.25, 0.55, 0.15, 0.5, 0.75, 1, 0.9, 1, 0); }
    if (S.heli) { g.player.x = hero.x; g.player.z = hero.z; g.player.y = hero.y; const Hh = g.police.heli; Hh.x = hero.x - 18; Hh.z = hero.z - 14; Hh.vx = hero.vx; Hh.vz = hero.vz; if (Hh.y < 30) Hh.y = 44; g.police.updateHeli(h); }
    if (S.crash) this.crashStep(lt, h);
    if (S.jump) this.jumpStep(S, lt, h);
    if (S.carousel) this.carouselStep(S, lt);
    // the city around the cars (props and the crowd follow the 'player' position)
    if (hero.active) { g.player.x = hero.x; g.player.z = hero.z; g.player.y = hero.y; }
    const dyn = []; for (const v of g.traffic.vehicles) if (v.active && v.ctrl) dyn.push(v);
    this.clearRoad(S);
    g.dynamicCars(h);
    g.props.update(h, dyn);
    g.crowd.update(h);
    g.culler.update(g.camera, 420); g.people.cullR = 260;
    g.fx.update(h); g.fx.setScale(window.innerHeight);
  }
  enterShot(i) {
    const g = this.g, S = this.shots[i];
    this.shotI = i; this.lookInit = false;
    g.tod.setHour(Array.isArray(S.hour) ? S.hour[0] : S.hour);
    for (const v of this.cars) if (v.ctrl === 'trailer') v.active = false;
    for (const v of this.cops) v.siren = false;
    g.police.stars = S.heli ? 4 : 0;
    if (!S.heli) { const H = g.police.heli; H.on = false; H.mesh.visible = false; H.cone.visible = false; H.spot.visible = false; }
    else if (!g.police.heli.on) { const H = g.police.heli; H.on = true; H.x = this.T.hero.x - 60; H.z = -560; H.y = 48; H.vx = 0; H.vz = 25; H.lx = 697; H.lz = -560; H.t = 0; }
    if (S.cones) this.buildCones(S.cones.x);
    if (S.lowg) this.lowgT = 0;
    // place the cars of this shot, then fill the streets around the new camera
    this.pose(S.t0, true);
    this.warmup();
  }
  // let traffic and people settle around the new camera, as if they had been there all along
  warmup() {
    const g = this.g, cam = this.fake || (this.fake = new THREE.PerspectiveCamera(60, 1.7, 1, 5000));
    cam.position.copy(g.camera.position); cam.position.y = Math.max(cam.position.y, 2);
    cam.lookAt(cam.position.x, cam.position.y + 100, cam.position.z + 1); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    for (let k = 0; k < 24; k++) { g.traffic.update(0.05, cam, g.tod); if (k % 3 === 0) g.people.update(0.05, cam, g.tod); this.clearRoad(this.shots[this.shotI]); }
  }
  // traffic in the stunt cars' way slides aside (or is not there when nobody looks)
  clearRoad(S) {
    if (!S.hero && !S.jump && !S.lowg) return;
    const tr0 = this.g.traffic, H = this.hero;
    if (!H.active) return;
    const fx = Math.sin(H.heading), fz = Math.cos(H.heading);
    for (const v of tr0.vehicles) {
      if (!v.active || v.ctrl) continue;
      const dx = v.x - H.x, dz = v.z - H.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      if (along > -70 && along < 150 && side < 4.2) tr0.deactivate(v);
      else if (S.cops && along < 0 && along > -70 && side < 8) tr0.deactivate(v);
    }
  }

  // ------------------------------------------------------- set pieces --
  buildCones(x0) {
    const P = this.g.props;
    for (let i = -6; i <= 6; i++) for (let j = 0; j < 2; j++) {
      const it = P.add(j ? 'box' : (i % 2 ? 'cone' : 'box'), x0 + j * 1.3, 292.5 + i * 0.95, Math.PI / 2);
      if (it) { it.toy = true; it.life = 14; }
    }
  }
  crashStep(lt, h) {
    const g = this.g, cop = this.cops[0], bus = this.bus;
    if (!this.ev.crash && lt >= 1.0) {
      this.ev.crash = true;
      const x = (cop.x + bus.x) / 2, z = cop.z + 3;
      g.fx.sparks(x, 1.2, z, 40); g.props.debris(x, 0.8, z, 0, 18, 4); for (let k = 0; k < 10; k++) g.fx.dust(x + (Math.random() - 0.5) * 4, 0.4, z + (Math.random() - 0.5) * 4);
      this.shake = 0.7;
    }
    if (!this.ev.boom && lt >= 2.5) {
      this.ev.boom = true;
      cop.ctrl = 'phys'; cop.vx = 0; cop.vz = 0; cop.speed = 0; cop.av = 0; cop.hp = 0; cop.noExplode = false;
      g.explode(cop); this.shake = 1.0;
    }
    if (this.ev.crash && !this.ev.boom && Math.random() < 0.5) g.fx.carSmoke(cop.x, cop.y + 1.2, cop.z, 10, h);
  }
  jumpStep(S, lt, h) {
    const g = this.g, J = this.jumpState;
    if (J && J.landed && !this.ev['land' + S.t0]) {
      this.ev['land' + S.t0] = true;
      const v = this.hero;
      for (let k = 0; k < 24; k++) g.fx.dust(v.x + (Math.random() - 0.5) * 5, v.y, v.z + (Math.random() - 0.5) * 4);
      g.fx.sparks(v.x, v.y + 0.3, v.z, 24); this.shake = 0.9;
    }
  }
  carouselStep(S, lt) {
    const g = this.g, k = Math.floor(lt / 0.5);
    if (k !== this.carK && k < this.carousel.length) {
      this.carK = k;
      const v = this.carousel[k];
      for (let q = 0; q < 18; q++) { const a = q / 18 * Math.PI * 2; g.fx.smoke.add(S.carousel.x + Math.cos(a) * 3, 0.4, S.carousel.z + Math.sin(a) * 3, Math.cos(a) * 3, 0.6, Math.sin(a) * 3, 0.7, 0.6, 2.4, 0.9, 0.88, 0.84, 0.5, 2); }
      g.fx.sparks(S.carousel.x, 1.5, S.carousel.z, 20);
      void v;
    }
  }

  // ------------------------------------------------- pose (per frame) --
  // everything that is a pure function of time: the directed cars and the camera
  pose(t, fromStep) {
    const g = this.g, i = this.shotAt(t), S = this.shots[i], lt = t - S.t0, D = S.t1 - S.t0, k = clamp(lt / D, 0, 1);
    const W = g.world, Hs = this.T.hero, hero = this.hero;
    const place = (v, x, z, hd, y, sp, roll = 0, pitch = 0) => {
      const fx = Math.sin(hd), fz = Math.cos(hd);
      if (y === undefined) { let gy = W.surface(x, z, (v.y || 0) + 1.5); if (gy > 1e5) gy = v.y || 0; y = gy; }
      v.active = true; v.x = x; v.z = z; v.y = y; v.heading = hd; v.speed = sp; v.vx = fx * sp; v.vz = fz * sp; v.roll = roll; v.pitch = pitch; v.brake = 0;
    };
    if (S.hero) {
      const s = S.hero.s(lt), s2 = S.hero.s(lt + 0.05), p = S.hero.path.at(s);
      const sp = (s2 - s) / 0.05;
      let hd = p.h, slip = 0;
      if (S.hero.drift) { slip = clamp(p.c * S.hero.drift, -0.85, 0.85); hd = p.h + slip; }
      let yy; if (S.hero.deck) { const be = W.bridge; yy = g.city.bridgeDeck(clamp((p.z - be.z0) / (be.z1 - be.z0), 0, 1)); }
      place(hero, p.x, p.z, hd, yy, sp, clamp(-p.c * sp * 0.25, -0.09, 0.09));
      Hs.slip = slip;
    }
    if (S.cops) {
      S.cops.gaps.forEach((gap, j) => {
        const v = this.cops[j], s = S.hero.s(lt) - gap, p = S.cops.path.at(s, S.cops.lat[j]);
        if (S.crash && j === 0 && this.ev.crash) return this.crashPose(v, lt);
        if (v.ctrl !== 'trailer') return;
        place(v, p.x, p.z, p.h + Math.sin(t * 2.3 + j) * 0.02, undefined, S.hero.s(lt + 0.05) / 0.05 - S.hero.s(lt) / 0.05);
        v.siren = true;
      });
    }
    if (S.cop0) { const v = this.cops[3]; const [x, z, hd] = S.cop0.still; place(v, x, z, hd, undefined, 0); v.siren = true; }
    if (S.crash) { if (!this.ev.crash) { place(this.bus, 691.5, -126, Math.PI / 2 - 0.3, undefined, 0); } else this.busPose(lt); }
    if (S.jump) this.jumpPose(S, lt);
    if (S.lowg) this.lowgPose(S, lt);
    if (S.carousel) {
      const kk = Math.min(this.carousel.length - 1, Math.floor(lt / 0.5));
      this.carousel.forEach((v, j) => { if (j === kk) { const pop = clamp((lt - j * 0.5) / 0.12, 0, 1); place(v, S.carousel.x, S.carousel.z, lt * 1.6 + j, 0.02 + (1 - easeOut(pop)) * 1.6, 0); } else v.active = false; });
    }
    Hs.x = hero.x; Hs.y = hero.y; Hs.z = hero.z; Hs.h = hero.heading;
    if (fromStep) return;
    this.camera(S, lt, k, t);
    this.overlay(t, S);
  }
  crashPose(v, lt) {
    // the lead cruiser clips the bus and tumbles across the junction
    if (v.ctrl !== 'trailer') return;
    const u = clamp(lt - 1.0, 0, 2.0), e = easeOut(clamp(u / 1.3, 0, 1));
    const x = 692.5 + e * 9, z = -129 + e * 16, y = Math.max(0, 2.4 * Math.sin(Math.min(Math.PI, u * 2.6))) + 0.02;
    v.active = true; v.x = x; v.z = z; v.y = y; v.heading = Math.PI * 0.05 + e * 2.6; v.roll = Math.min(Math.PI, u * 4.2) * (u < 0.75 ? 1 : 1); v.pitch = 0.2 * Math.sin(u * 6) * (1 - e);
    v.speed = 0; v.vx = 0; v.vz = 0; v.siren = u < 0.4;
  }
  busPose(lt) { const v = this.bus, u = easeOut(clamp((lt - 1.0) / 0.8, 0, 1)); v.active = true; v.x = 691.5 - u * 1.2; v.z = -126 + u * 2.6; v.heading = Math.PI / 2 - 0.3 + u * 0.22; v.y = 0.02; }
  // ramp jump on the beach; tau is story time (slows to a quarter in the air)
  jumpPose(S, lt) {
    const J = S.jump, v = this.hero;
    let tau;
    if (J.tau0 !== undefined) tau = J.tau0 + lt;
    else tau = lt < 0.5 ? lt : lt < 3.7 ? 0.5 + (lt - 0.5) * 0.25 : 1.3 + (lt - 3.7);
    const rampX0 = 294.5, rampX1 = 305.5, ht = 2.6, base = 1.17, ang = Math.atan2(ht, rampX1 - rampX0);
    const x0 = J.x0, vv = J.v, tR = (rampX0 - x0) / vv, tTop = tR + (rampX1 - rampX0) / vv;
    const gz = 14, vy0 = vv * Math.sin(ang) * 1.25, vx = vv * Math.cos(ang);
    let x, y, pitch = 0;
    const land = tTop + (vy0 + Math.sqrt(vy0 * vy0 + 2 * gz * ht)) / gz;
    if (tau < tR) { x = x0 + vv * tau; y = base; }
    else if (tau < tTop) { x = x0 + vv * tau; y = base + (x - rampX0) / (rampX1 - rampX0) * ht; pitch = -ang; }
    else if (tau < land) { const u = tau - tTop; x = rampX1 + vx * u; y = base + ht + vy0 * u - gz / 2 * u * u; pitch = -Math.atan2(vy0 - gz * u, vx) * 0.8; }
    else { const u = tau - land; x = rampX1 + vx * (land - tTop) + vx * u * Math.max(0.7, 1 - u * 0.1); y = base; pitch = 0.05 * Math.exp(-u * 6) * Math.sin(u * 30); }
    this.jumpState = { landed: tau >= land, air: tau >= tTop && tau < land };
    v.active = true; v.x = x; v.z = 612; v.y = y; v.heading = Math.PI / 2; v.pitch = pitch; v.roll = this.jumpState.air ? Math.sin((tau - tTop) * 2.2) * 0.12 : 0; v.speed = vv; v.vx = vv; v.vz = 0;
    this.jumpTau = tau;
  }
  lowgPose(S, lt) {
    const J = S.lowg, v = this.hero, rampX0 = 233.5, rampX1 = 244.5, ht = 2.6;
    let gy = this.g.world.surface(J.x0, -118, 2); if (gy > 1e5) gy = 0.15;
    const vv = J.v, tR = (rampX0 - J.x0) / vv, tTop = tR + (rampX1 - rampX0) / vv;
    const vy0 = 12, vx = vv * 0.9, gz = 4.2;
    let x, y, pitch = 0;
    if (lt < tR) { x = J.x0 + vv * lt; y = gy; }
    else if (lt < tTop) { x = J.x0 + vv * lt; y = gy + (x - rampX0) / (rampX1 - rampX0) * ht; pitch = -0.23; }
    else { const u = lt - tTop; x = rampX1 + vx * u; y = gy + ht + vy0 * u - gz / 2 * u * u; pitch = -0.23 + u * 0.1; }
    v.active = true; v.x = x; v.z = -118; v.y = y; v.heading = Math.PI / 2; v.pitch = pitch; v.roll = lt > tTop ? (lt - tTop) * 0.9 : 0; v.speed = vv; v.vx = vv; v.vz = 0;
  }

  // -------------------------------------------------------- camera ----
  camera(S, lt, k, t) {
    const g = this.g, cam = g.camera, Hs = this.T.hero;
    let c;
    if (S.heliCam) {
      const H = g.police.heli;
      c = { p: [Hs.x - 9 + k * 3, Hs.y + lerp(20, 15, k), Hs.z - 20], l: [Hs.x, Hs.y, Hs.z + 4], fov: 52 }; void H;
    } else if (S.slow) {
      // bullet time: orbit the car in the air
      const a = Math.PI + 0.9 - ease(k) * 2.2, r = lerp(10, 8, k);
      c = { p: [Hs.x + Math.sin(a) * r, Hs.y + lerp(0.6, 2.6, k), Hs.z + Math.cos(a) * r], l: [Hs.x, Hs.y + 0.5, Hs.z], fov: lerp(60, 50, k) };
    } else c = S.cam(k, lt);
    const look = this.camLook.set(c.l[0], c.l[1], c.l[2]);
    if (c.lag) {
      // the operator follows the subject with a little lag
      if (!this.lookInit) { this.lookS.copy(look); this.lookInit = true; }
      const dt = Math.max(0, t - (this.lastT ?? t)); this.lookS.lerp(look, 1 - Math.exp(-dt * c.lag)); look.copy(this.lookS);
    }
    this.lastT = t;
    cam.position.set(c.p[0], c.p[1], c.p[2]);
    // shake from impacts (deterministic: a function of time)
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - 0.03); const s = this.shake * 0.35; cam.position.x += Math.sin(t * 61) * s; cam.position.y += Math.sin(t * 47 + 1) * s * 0.7; cam.position.z += Math.cos(t * 53) * s; }
    cam.lookAt(look);
    if (cam.fov !== c.fov || cam.near !== 0.3) { cam.fov = c.fov; cam.near = 0.3; cam.far = 3200; cam.updateProjectionMatrix(); }
    g.ctl.lookTarget.copy(look);
    // headlights on the hero at night
    const night = g.tod.lamps01 || 0, HL = g.headL, v = this.hero;
    if (v.active && night > 0.02) { const s = Math.sin(v.heading), co = Math.cos(v.heading); HL.position.set(v.x + s * (v.len / 2 + 0.2), v.y + 0.85, v.z + co * (v.len / 2 + 0.2)); HL.target.position.set(v.x + s * 24, v.y - 1.5, v.z + co * 24); HL.intensity = 28 * night; } else HL.intensity = 0;
    this.speedFx = S.speedFx || 0;
  }
  // ------------------------------------------------------- overlay ----
  overlay(t, S) {
    const ru = getLang() === 'ru';
    // letterbox, black interstitials and the fade at both ends
    const blk = this.$('.blk');
    let b = S.black ? 1 : t < 0.5 ? 1 - t / 0.5 : t > LENGTH - 3.6 ? clamp((t - (LENGTH - 3.6)) / 2.4, 0, 1) : 0;
    if (S.logo) b = Math.max(b, 0.32 * clamp((t - S.t0) / 1.5, 0, 1));
    blk.style.opacity = b.toFixed(3);
    // flash on the big hits
    const hits = [32, 48, 66];
    let f = 0; for (const hT of hits) if (t >= hT && t < hT + 0.35) f = Math.max(f, 1 - (t - hT) / 0.35);
    this.$('.flash').style.opacity = (f * 0.55).toFixed(3);
    // title cards
    const ci = CARDS.findIndex(c => t >= c.t0 && t < c.t1);
    const card = this.$('.card');
    if (ci !== this.cardI) {
      this.cardI = ci;
      if (ci >= 0) { const C = CARDS[ci]; card.className = 'card' + (C.big ? ' big' : ''); card.style.top = C.pos === 'low' ? '74%' : C.pos === 'high' ? '27%' : '50%'; card.querySelector('.l').innerHTML = tr(C.k); card.querySelector('.k').textContent = C.kick ? tr(C.kick) : ''; }
    }
    if (ci >= 0) {
      const C = CARDS[ci], u = (t - C.t0) / (C.t1 - C.t0), a = Math.min(1, (t - C.t0) / 0.35, (C.t1 - t) / 0.4);
      card.style.opacity = clamp(a, 0, 1).toFixed(3);
      card.style.transform = `translateY(-50%) scale(${(1 + u * 0.05).toFixed(4)})`;
      card.querySelector('.l').style.letterSpacing = (C.big ? 0.22 + u * 0.08 : 0.12 + u * 0.05).toFixed(3) + 'em';
    } else card.style.opacity = 0;
    // logo
    const lg = this.$('.logo');
    if (S.logo) {
      if (!this.logoSet || this.logoLang !== ru) { this.logoSet = true; this.logoLang = ru; lg.querySelector('.n').textContent = tr('title.name'); lg.querySelector('.s').textContent = tr('load.sub'); lg.querySelector('.f').innerHTML = tr('tr.feat') + '<br><b>' + tr('tr.cta') + '</b>'; }
      const u = t - S.t0;
      lg.style.opacity = clamp(Math.min(u / 0.25, (LENGTH - 1.4 - t) / 1.6), 0, 1).toFixed(3);
      lg.style.transform = `translateY(-58%) scale(${(1.06 - 0.06 * easeOut(clamp(u / 2.5, 0, 1)) + u * 0.004).toFixed(4)})`;
      lg.querySelector('.f').style.opacity = clamp((u - 1.4) / 0.8, 0, 1).toFixed(3);
    } else lg.style.opacity = 0;
  }
}
