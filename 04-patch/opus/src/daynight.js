// Time of day: sun and moon, sky palette, exposure, street lamps, windows that
// switch on one by one in the evening, shop fronts, neon. Everything that glows
// reads `tod.night` / `tod.lamps` so vehicles and people can follow.
import * as THREE from 'three';
import { SKYU } from './sky.js';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// share of windows lit, by hour (piecewise linear)
const LIT_CURVE = [[0, 0.26], [3, 0.14], [5, 0.12], [6.5, 0.34], [8, 0.16], [12, 0.1], [16, 0.14], [17.5, 0.33], [19, 0.5], [21, 0.52], [23, 0.36], [24, 0.26]];
function curve(c, h) {
  for (let i = 0; i < c.length - 1; i++) if (h >= c[i][0] && h <= c[i + 1][0]) return lerp(c[i][1], c[i + 1][1], (h - c[i][0]) / (c[i + 1][0] - c[i][0]));
  return c[0][1];
}

export const KEY_TIMES = [[6.4, 'Sunrise'], [8.3, 'Morning rush'], [12.5, 'Noon'], [17.5, 'Golden hour'], [19.1, 'Dusk'], [22, 'Night'], [2.5, 'Small hours']];

export class TimeOfDay {
  constructor({ renderer, scene, sun, hemi, sky, env, water, bmats, lamps }) {
    Object.assign(this, { renderer, scene, sun, hemi, sky, env, water, bmats, lamps });
    this.hour = 17.5;
    this.rate = 1 / 30;          // game hours per real second (a day lasts 12 minutes)
    this.paused = false;
    this.sunDir = new THREE.Vector3();
    this.lightDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3(0.35, 0.62, -0.7).normalize();
    this.uLit = { value: 0.33 };
    this.night = 0; this.day = 0; this.gold = 1; this.lamps01 = 0;
    this.lastEnv = { k: null, t: -1 };
    this.cols = {
      sunLow: new THREE.Color(0xff7a3a), sunGold: new THREE.Color(0xffb070), sunHigh: new THREE.Color(0xfff2e2),
      moon: new THREE.Color(0x9fb4ff),
      hemiSkyG: new THREE.Color(0xc4b4c4), hemiGrG: new THREE.Color(0x7a5a48),
      hemiSkyD: new THREE.Color(0xc6dcff), hemiGrD: new THREE.Color(0x8a7c66),
      hemiSkyN: new THREE.Color(0x4a5a90), hemiGrN: new THREE.Color(0x3a2e30),
      lampOff: new THREE.Color(0.55, 0.55, 0.52), lampOn: new THREE.Color(1.0, 0.78, 0.48).multiplyScalar(2.4),
      groundG: new THREE.Color(0x3a3036), groundD: new THREE.Color(0x52575c), groundN: new THREE.Color(0x0c0c12),
    };
    this.tmp = new THREE.Color(); this.tmp2 = new THREE.Color();
    this.patchWindows();
  }

  // windows: each cell of the facade atlas has its own switch-on threshold
  patchWindows() {
    const uLit = this.uLit;
    for (const k of ['office', 'glass', 'deco', 'stucco', 'hotel', 'brick', 'metal']) {
      const m = this.bmats[k]; if (!m) continue;
      m.userData.baseEmi = m.emissiveIntensity;
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uLit = uLit;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uLit;')
          .replace('#include <emissivemap_fragment>', `
#ifdef USE_EMISSIVEMAP
  vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
  vec2 wcell = floor( vEmissiveMapUv * 8.0 + 0.001 );
  float wr = fract( sin( dot( wcell, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  totalEmissiveRadiance *= emissiveColor.rgb * step( wr, uLit );
#endif`);
      };
    }
    this.bmats.shop.userData.baseEmi = this.bmats.shop.emissiveIntensity;
  }

  computeSun(h) {
    // sunrise ~6:00, sunset ~18:50; azimuth swings from south-east to west
    const elev = 0.80 * Math.sin(Math.PI * (h - 6.0) / 12.85);
    const az = (h - 12) * 0.152;      // radians from south towards west
    const ce = Math.cos(elev);
    this.sunDir.set(-Math.sin(az) * ce, Math.sin(elev), Math.cos(az) * ce);
    return this.sunDir;
  }

  setHour(h) { this.hour = ((h % 24) + 24) % 24; }
  step(dh) { this.setHour(this.hour + dh); }
  nextKey() {
    const h = this.hour;
    const sorted = KEY_TIMES.map(k => k[0]).sort((a, b) => a - b);
    const nx = sorted.find(t => t > h + 0.05);
    this.setHour(nx === undefined ? sorted[0] : nx);
    return KEY_TIMES.find(k => k[0] === this.hour);
  }
  get clock() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  update(dt, time) {
    if (!this.paused) this.setHour(this.hour + dt * this.rate);
    const s = this.computeSun(this.hour), y = s.y;
    const night = smooth(0.03, -0.14, y);
    const day = smooth(0.24, 0.55, y);
    const gold = Math.max(0, 1 - night - day);
    this.night = night; this.day = day; this.gold = gold;
    SKYU.uSunDir.value.copy(s);
    SKYU.uSkyK.value.set(day, gold, night, time);
    this.sky.material.uniforms.uMoon.value.copy(this.moonDir);

    // sun by day, moon by night (switch while both are dark)
    const sunI = 4.2 * smooth(-0.03, 0.08, y) * (1 - 0.18 * day);
    const moonI = 0.75 * smooth(-0.03, -0.16, y);
    const sc = this.tmp;
    if (y < 0.25) sc.copy(this.cols.sunLow).lerp(this.cols.sunGold, smooth(0.0, 0.25, y));
    else sc.copy(this.cols.sunGold).lerp(this.cols.sunHigh, smooth(0.25, 0.6, y));
    if (y > -0.03) { this.sun.color.copy(sc); this.sun.intensity = sunI; this.lightDir.copy(s); if (this.lightDir.y < 0.06) this.lightDir.y = 0.06; this.lightDir.normalize(); }
    else { this.sun.color.copy(this.cols.moon); this.sun.intensity = moonI; this.lightDir.copy(this.moonDir); }

    const H = this.hemi, C = this.cols;
    H.color.setRGB(C.hemiSkyD.r * day + C.hemiSkyG.r * gold + C.hemiSkyN.r * night, C.hemiSkyD.g * day + C.hemiSkyG.g * gold + C.hemiSkyN.g * night, C.hemiSkyD.b * day + C.hemiSkyG.b * gold + C.hemiSkyN.b * night);
    H.groundColor.setRGB(C.hemiGrD.r * day + C.hemiGrG.r * gold + C.hemiGrN.r * night, C.hemiGrD.g * day + C.hemiGrG.g * gold + C.hemiGrN.g * night, C.hemiGrD.b * day + C.hemiGrG.b * gold + C.hemiGrN.b * night);
    H.intensity = 1.0 * day + 0.35 * gold + 1.0 * night;
    this.scene.environmentIntensity = 0.75 * day + 0.36 * gold + 0.12 * night;
    this.renderer.toneMappingExposure = 0.88 * day + 0.95 * gold + 1.18 * night;
    this.scene.fog.density = 0.0003 * day + 0.0003 * gold + 0.00034 * night;
    if (this.water) {
      this.water.material.envMapIntensity = 1.0 * day + 1.25 * gold + 0.9 * night;
      this.water.material.color.setRGB(0.008 * day + 0.0033 * gold + 0.001 * night, 0.07 * day + 0.034 * gold + 0.005 * night, 0.11 * day + 0.054 * gold + 0.01 * night);
    }

    // street lamps: on when the sun gets low, off in the morning
    const lamps = smooth(0.34, 0.2, y);
    this.lamps01 = lamps;
    if (this.lamps) {
      this.lamps.headMat.color.copy(C.lampOff).lerp(C.lampOn, lamps);
      this.lamps.glowMat.opacity = 0.75 * lamps;
      this.lamps.poolMat.opacity = 0.95 * lamps * (0.3 + 0.7 * night);
      this.lamps.poolMesh.visible = lamps > 0.01;
      this.lamps.glow.visible = lamps > 0.01;
    }

    // windows: share of lit windows follows the hour, brightness follows the sky
    this.uLit.value = curve(LIT_CURVE, this.hour);
    const emiK = 0.22 * day + 1.0 * gold + 1.15 * night;
    for (const k of ['office', 'glass', 'deco', 'stucco', 'hotel', 'brick', 'metal']) { const m = this.bmats[k]; m.emissiveIntensity = m.userData.baseEmi * emiK; }
    const shopOpen = curve([[0, 0.45], [2, 0.25], [6, 0.3], [8, 1], [20, 1], [23, 0.8], [24, 0.45]], this.hour);
    this.bmats.shop.emissiveIntensity = this.bmats.shop.userData.baseEmi * (0.25 * day + 1.0 * gold + 1.25 * night) * shopOpen;
    this.bmats.neon.color.setScalar(0.55 + 0.45 * gold + 0.75 * night);

    // re-capture the environment map when the sky has changed enough
    const k = Math.round(y * 40) + ':' + Math.round(night * 10);
    if (k !== this.lastEnv.k && time - this.lastEnv.t > 0.4) {
      this.lastEnv.k = k; this.lastEnv.t = time;
      const g = this.tmp2.setRGB(C.groundD.r * day + C.groundG.r * gold + C.groundN.r * night, C.groundD.g * day + C.groundG.g * gold + C.groundN.g * night, C.groundD.b * day + C.groundG.b * gold + C.groundN.b * night);
      const tex = this.env.capture(g);
      this.scene.environment = tex;
      if (this.water) this.water.material.envMap = tex;
    }
  }
}
