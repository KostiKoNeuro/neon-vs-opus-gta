/**
 * Solmara 24-Hour Day & Night Cycle Controller + Instanced Night Illumination Layer.
 * Smoothly interpolates solar/lunar arcs, atmospheric sky & fog palettes, PMREM reflections,
 * coastal water reflections, building window glow, glowing streetlamp halos, warm sidewalk
 * light pools, and landmark night lighting.
 *
 * Controls:
 *   - T       : Cycle curated times of day (Noon -> Golden Hour -> Sunset -> Night -> Dawn)
 *   - - / =   : Scrub time backward / forward smoothly
 *   - P       : Pause / resume automatic day-night progression
 */

import * as THREE from 'three';
import { clamp, smoothstep, lerp } from '../city/config.js';

/** Curated presets for quick 'T' cycling */
export const TIME_PRESETS = [
  { hour: 12.5, label: 'Mediterranean Noon' },
  { hour: 17.6, label: 'Golden Hour' },
  { hour: 19.25, label: 'Crimson Sunset' },
  { hour: 22.5, label: 'Starlit Harbor Night' },
  { hour: 6.15, label: 'Coastal Dawn' },
];

/** Smooth 24-hour atmosphere keyframes (sorted by hour 0..24) */
const SOLAR_KEYS = [
  {
    h: 0.0,
    zenith: 0x060d1c, mid: 0x0e1d36, horizon: 0x1a2d4a, glow: 0x3b5278,
    cloudLit: 0x3a4d6d, cloudShadow: 0x111a2b,
    lightCol: 0x7ea6e0, lightInt: 0.56,
    hemiSky: 0x263f6e, hemiGnd: 0x1b1922, hemiInt: 0.58,
    fillCol: 0x456396, fillInt: 0.24,
    fogCol: 0x121f35, fogDens: 0.00060,
    waterDeep: 0x061524, waterShallow: 0x0c3445,
    exposure: 1.06, envKey: 'night', envInt: 0.55,
  },
  {
    h: 4.8,
    zenith: 0x0b152c, mid: 0x1b2d4d, horizon: 0x364462, glow: 0x7a576a,
    cloudLit: 0x695a73, cloudShadow: 0x1c253b,
    lightCol: 0x9bb2d9, lightInt: 0.52,
    hemiSky: 0x354d7a, hemiGnd: 0x241e26, hemiInt: 0.62,
    fillCol: 0x5c729c, fillInt: 0.26,
    fogCol: 0x232d45, fogDens: 0.00064,
    waterDeep: 0x081e30, waterShallow: 0x134254,
    exposure: 1.05, envKey: 'night', envInt: 0.62,
  },
  {
    h: 6.15, // Rosy Mediterranean Dawn
    zenith: 0x234c85, mid: 0x6d8eb5, horizon: 0xf4b68c, glow: 0xff9359,
    cloudLit: 0xffd5b0, cloudShadow: 0x7c7694,
    lightCol: 0xffbe88, lightInt: 2.05,
    hemiSky: 0x8bb6e6, hemiGnd: 0x7a5d52, hemiInt: 0.85,
    fillCol: 0x89a9e0, fillInt: 0.34,
    fogCol: 0xe3b89c, fogDens: 0.00058,
    waterDeep: 0x0f4763, waterShallow: 0x24929c,
    exposure: 1.06, envKey: 'sunset', envInt: 0.90,
  },
  {
    h: 8.5, // Crisp Sunlit Morning
    zenith: 0x1c62b5, mid: 0x5ba8df, horizon: 0xd4e6ee, glow: 0xffe8c2,
    cloudLit: 0xfffcf5, cloudShadow: 0xb7c6d4,
    lightCol: 0xfff1d6, lightInt: 3.15,
    hemiSky: 0x88c7fa, hemiGnd: 0x8a7865, hemiInt: 1.02,
    fillCol: 0x8cbdf2, fillInt: 0.40,
    fogCol: 0xd2e2ea, fogDens: 0.00044,
    waterDeep: 0x0c5b7c, waterShallow: 0x22b5b8,
    exposure: 1.05, envKey: 'day', envInt: 1.0,
  },
  {
    h: 12.5, // Radiant Mediterranean Noon
    zenith: 0x1659ad, mid: 0x4c9fda, horizon: 0xc6e2f0, glow: 0xfff6e0,
    cloudLit: 0xffffff, cloudShadow: 0xb8cad9,
    lightCol: 0xfff8ea, lightInt: 3.45,
    hemiSky: 0x8eceff, hemiGnd: 0x948470, hemiInt: 1.08,
    fillCol: 0x96c8fa, fillInt: 0.42,
    fogCol: 0xcce0ec, fogDens: 0.00040,
    waterDeep: 0x0b5d80, waterShallow: 0x24bcc0,
    exposure: 1.03, envKey: 'day', envInt: 1.05,
  },
  {
    h: 16.2, // Warm Late Afternoon
    zenith: 0x1b58a6, mid: 0x5d9fd0, horizon: 0xebd2b7, glow: 0xffd196,
    cloudLit: 0xfff3de, cloudShadow: 0xb5b8c9,
    lightCol: 0xffe0b0, lightInt: 3.18,
    hemiSky: 0x82c0f2, hemiGnd: 0x8d6e58, hemiInt: 0.98,
    fillCol: 0x8bb6f2, fillInt: 0.38,
    fogCol: 0xe6cdb5, fogDens: 0.00048,
    waterDeep: 0x0d5876, waterShallow: 0x26aeb3,
    exposure: 1.06, envKey: 'day', envInt: 1.0,
  },
  {
    h: 17.8, // Signature Solmara Golden Hour (matches Stage 1 glory!)
    zenith: 0x244e8c, mid: 0x6c8db3, horizon: 0xf2ba8c, glow: 0xff9b54,
    cloudLit: 0xffdeb8, cloudShadow: 0x8b829c,
    lightCol: 0xffc680, lightInt: 2.85,
    hemiSky: 0x7cb0e6, hemiGnd: 0x8a624c, hemiInt: 0.90,
    fillCol: 0x84a5e6, fillInt: 0.35,
    fogCol: 0xe8bfa0, fogDens: 0.00054,
    waterDeep: 0x0f4d69, waterShallow: 0x259aa1,
    exposure: 1.06, envKey: 'sunset', envInt: 0.96,
  },
  {
    h: 19.25, // Painterly Mediterranean Peach-Coral & Violet Sunset
    zenith: 0x1d3366, mid: 0x6f618a, horizon: 0xf09c6e, glow: 0xff824c,
    cloudLit: 0xffc094, cloudShadow: 0x574c6e,
    lightCol: 0xff9b63, lightInt: 1.85,
    hemiSky: 0x7372ab, hemiGnd: 0x5d4138, hemiInt: 0.76,
    fillCol: 0x6274ad, fillInt: 0.32,
    fogCol: 0xc28876, fogDens: 0.00056,
    waterDeep: 0x0d3652, waterShallow: 0x24737e,
    exposure: 1.07, envKey: 'sunset', envInt: 0.86,
  },
  {
    h: 20.45, // Luminous Blue Hour Dusk (City Lights Ignite!)
    zenith: 0x0b1733, mid: 0x1b3057, horizon: 0x45476e, glow: 0x8c565c,
    cloudLit: 0x625a7a, cloudShadow: 0x1f2842,
    lightCol: 0x8caae0, lightInt: 0.72,
    hemiSky: 0x354f82, hemiGnd: 0x262129, hemiInt: 0.68,
    fillCol: 0x4e6aa0, fillInt: 0.30,
    fogCol: 0x242e4a, fogDens: 0.00058,
    waterDeep: 0x081c30, waterShallow: 0x124354,
    exposure: 1.08, envKey: 'night', envInt: 0.70,
  },
  {
    h: 22.0, // Deep Starlit Mediterranean Night
    zenith: 0x071024, mid: 0x102242, horizon: 0x1d3456, glow: 0x3a547d,
    cloudLit: 0x3d5275, cloudShadow: 0x121d30,
    lightCol: 0x8db6ed, lightInt: 0.74,
    hemiSky: 0x2e4c80, hemiGnd: 0x211e29, hemiInt: 0.70,
    fillCol: 0x4d6fa6, fillInt: 0.30,
    fogCol: 0x14243d, fogDens: 0.00055,
    waterDeep: 0x061626, waterShallow: 0x0d3648,
    exposure: 1.07, envKey: 'night', envInt: 0.62,
  },
];

/** Soft radial additive glow texture (used for streetlamp halos & sidewalk light pools) */
function createSoftGlowTexture(innerRGBA, midRGBA) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0.0, innerRGBA);
  g.addColorStop(0.28, midRGBA);
  g.addColorStop(0.65, 'rgba(255, 178, 86, 0.14)');
  g.addColorStop(1.0, 'rgba(255, 160, 64, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Instanced Night Glow Layer for all streetlamps, canal/pier festoon lamps,
 * and sidewalk ground light pools (2 draw calls total!).
 */
function buildNightGlowLayer(lampAnchors, pierAndCanalLamps) {
  const group = new THREE.Group();
  group.name = 'NightLampGlows';

  const allLamps = [...lampAnchors, ...(pierAndCanalLamps || [])];
  const haloTex = createSoftGlowTexture('rgba(255, 248, 224, 0.95)', 'rgba(255, 206, 125, 0.48)');
  const poolTex = createSoftGlowTexture('rgba(255, 214, 138, 0.42)', 'rgba(255, 188, 96, 0.20)');

  // 1. Crossed soft billboard glow planes around every lantern globe (looks like volumetric bloom from every angle!)
  const p1 = new THREE.PlaneGeometry(3.6, 3.6);
  const p2 = new THREE.PlaneGeometry(3.6, 3.6);
  p2.rotateY(Math.PI * 0.5);
  const p3 = new THREE.PlaneGeometry(3.2, 3.2);
  p3.rotateX(Math.PI * 0.5);
  const haloGeo = mergeTexturedPlanes([p1, p2, p3]);

  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: 0xffd796,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const haloInst = new THREE.InstancedMesh(haloGeo, haloMat, allLamps.length);
  haloInst.frustumCulled = false;

  // 2. Warm ground light pool decals beneath streetlamps
  const poolGeo = new THREE.PlaneGeometry(11.5, 11.5);
  poolGeo.rotateX(-Math.PI * 0.5);
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    color: 0xffcf82,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const poolLamps = lampAnchors;
  const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, poolLamps.length);
  poolInst.frustumCulled = false;

  const dum = new THREE.Object3D();
  allLamps.forEach((l, i) => {
    const hOff = l.globeOffset !== undefined ? l.globeOffset : 5.9;
    const sc = l.haloScale || 1.0;
    dum.position.set(l.x, l.y + hOff, l.z);
    dum.rotation.set(0, (i * 0.7) % Math.PI, 0);
    dum.scale.setScalar(sc);
    dum.updateMatrix();
    haloInst.setMatrixAt(i, dum.matrix);
  });

  poolLamps.forEach((l, i) => {
    dum.position.set(l.x, l.y + 0.055, l.z);
    dum.rotation.set(0, 0, 0);
    dum.scale.setScalar(1.0);
    dum.updateMatrix();
    poolInst.setMatrixAt(i, dum.matrix);
  });

  group.add(haloInst, poolInst);
  return { group, haloMat, poolMat, haloInst, poolInst };
}

function mergeTexturedPlanes(planes) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let offset = 0;
  for (const g of planes) {
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const idx = g.index;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
    }
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + offset);
    }
    offset += pos.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setIndex(indices);
  return out;
}

export class DayNightCycle {
  constructor({ scene, renderer, sky, water, lighting, materials, envMaps, landmarks, lampAnchors, extraGlowLamps }) {
    this.scene = scene;
    this.renderer = renderer;
    this.sky = sky;
    this.water = water;
    this.lighting = lighting;
    this.materials = materials;
    this.envMaps = envMaps;
    this.landmarks = landmarks;
    this.lampAnchors = lampAnchors || [];

    // Start in warm late afternoon so the cinematic tour sweeps smoothly through
    // golden hour -> sunset -> glowing night -> rosy dawn -> crisp Mediterranean noon!
    this.hour = 15.8;
    this.paused = false;
    this.tourTimeSpeed = 0.235; // ~102 seconds per full 24h cycle (syncs with tour!)
    this.freeTimeSpeed = 0.10;  // Relaxed ~4 minutes per full day when exploring freely
    this.presetIndex = 1;
    this.activeEnvKey = '';

    // Smoothly interpolated outputs
    this.nightFactor = 0;
    this.duskFactor = 0;
    this.rushHourFactor = 0.5;
    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();

    // Reusable scratch Colors (zero per-frame allocations)
    this._cA = new THREE.Color();
    this._cB = new THREE.Color();
    this._cOut = new THREE.Color();

    // Build instanced night streetlamp halos & warm sidewalk light pools
    this.nightGlow = buildNightGlowLayer(this.lampAnchors, extraGlowLamps);
    scene.add(this.nightGlow.group);

    this._bindKeyboard();
    this.applyHour(this.hour);
  }

  _bindKeyboard() {
    this._scrubKeys = new Set();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyT') {
        this.cyclePreset();
      } else if (e.code === 'KeyP') {
        this.paused = !this.paused;
      } else if (e.code === 'Minus' || e.code === 'Equal' || e.code === 'Comma' || e.code === 'Period') {
        this._scrubKeys.add(e.code);
      }
    });
    window.addEventListener('keyup', (e) => {
      this._scrubKeys.delete(e.code);
    });
  }

  cyclePreset() {
    this.presetIndex = (this.presetIndex + 1) % TIME_PRESETS.length;
    this.hour = TIME_PRESETS[this.presetIndex].hour;
    this.applyHour(this.hour);
  }

  setHour(hour, pause = null) {
    this.hour = ((hour % 24) + 24) % 24;
    if (pause !== null) this.paused = Boolean(pause);
    this.applyHour(this.hour);
  }

  _lerpHex(hexA, hexB, t, targetColor) {
    this._cA.setHex(hexA);
    this._cB.setHex(hexB);
    targetColor.copy(this._cA).lerp(this._cB, t);
  }

  _sampleAtmosphere(h) {
    let k0 = SOLAR_KEYS[SOLAR_KEYS.length - 1];
    let k1 = SOLAR_KEYS[0];
    let t = 0;

    for (let i = 0; i < SOLAR_KEYS.length; i++) {
      const a = SOLAR_KEYS[i];
      const b = SOLAR_KEYS[(i + 1) % SOLAR_KEYS.length];
      const hA = a.h;
      const hB = i === SOLAR_KEYS.length - 1 ? b.h + 24.0 : b.h;
      const hCheck = h < SOLAR_KEYS[0].h ? h + 24.0 : h;
      if (hCheck >= hA && hCheck <= hB) {
        k0 = a;
        k1 = b;
        const rawT = (hCheck - hA) / Math.max(0.001, hB - hA);
        t = rawT * rawT * (3 - 2 * rawT); // Smooth Hermite interpolation
        break;
      }
    }
    return { k0, k1, t };
  }

  applyHour(hour) {
    const h = ((hour % 24) + 24) % 24;
    this.hour = h;

    // 1. Realistic Mediterranean solar arc:
    // Rises ~06:00 in East (+X/+Z), peaks ~13:00 high South-West, sets ~19:30 in West-Southwest (-X/+Z)
    const sunAngle = ((h - 6.0) / 13.5) * Math.PI; // 0 at 06:00, PI/2 at 12:45, PI at 19:30
    const elevation = Math.sin(sunAngle) * 1.06; // Peaks ~61 deg
    const azimuthDeg = lerp(98, 262, clamp((h - 5.5) / 14.5, 0, 1));
    const azRad = THREE.MathUtils.degToRad(azimuthDeg);
    const cosEl = Math.cos(elevation);

    this.sunDir.set(
      cosEl * Math.sin(azRad),
      Math.sin(elevation),
      cosEl * Math.cos(azRad)
    ).normalize();

    // Moon follows a graceful opposing night arc (high across southern harbor sky at midnight)
    const moonHour = (h + 12.0) % 24;
    const moonPhase = ((moonHour - 6.0) / 13.5) * Math.PI;
    const moonEl = Math.max(0.22, Math.sin(moonPhase) * 0.78);
    const moonAz = THREE.MathUtils.degToRad(152 + ((h > 12 ? h - 24 : h) * 6.5));
    this.moonDir.set(
      Math.cos(moonEl) * Math.sin(moonAz),
      Math.sin(moonEl),
      Math.cos(moonEl) * Math.cos(moonAz)
    ).normalize();

    // Night & dusk blending curves (smooth, zero snaps!)
    const sunY = this.sunDir.y;
    this.nightFactor = clamp(smoothstep(0.10, -0.10, sunY), 0, 1);
    this.duskFactor = clamp(smoothstep(0.32, 0.02, sunY) * (1.0 - smoothstep(-0.02, -0.16, sunY)), 0, 1);
    const cityLightFactor = clamp(smoothstep(0.18, -0.04, sunY), 0, 1);

    // Commute / rush-hour rhythm (peaks at 8:30 & 17:45, quietest at 03:00)
    const morningRush = Math.exp(-Math.pow((h - 8.5) / 2.2, 2));
    const eveningRush = Math.exp(-Math.pow((h - 17.8) / 2.5, 2));
    const nightQuiet = smoothstep(22.0, 24.0, h) + smoothstep(5.5, 2.5, h);
    this.rushHourFactor = clamp(0.45 + 0.55 * Math.max(morningRush, eveningRush) - 0.35 * clamp(nightQuiet, 0, 1), 0.25, 1.0);

    // 2. Interpolate Atmospheric Keyframes
    const { k0, k1, t } = this._sampleAtmosphere(h);

    const su = this.sky.uniforms;
    su.uSunDir.value.copy(this.sunDir);
    su.uMoonDir.value.copy(this.moonDir);
    this._lerpHex(k0.zenith, k1.zenith, t, su.uZenithColor.value);
    this._lerpHex(k0.mid, k1.mid, t, su.uMidColor.value);
    this._lerpHex(k0.horizon, k1.horizon, t, su.uHorizonColor.value);
    this._lerpHex(k0.glow, k1.glow, t, su.uGlowColor.value);
    this._lerpHex(k0.cloudLit, k1.cloudLit, t, su.uCloudLitColor.value);
    this._lerpHex(k0.cloudShadow, k1.cloudShadow, t, su.uCloudShadowColor.value);
    su.uSunDiscStrength.value = clamp(smoothstep(-0.06, 0.08, sunY), 0, 1);
    su.uNightFactor.value = this.nightFactor;
    su.uCityGlowStrength.value = cityLightFactor;

    // 3. Primary Directional Light (smoothly hands off from Sun to Moon near horizon)
    const useMoon = this.nightFactor > 0.65;
    this.lighting.setPrimaryLightDirection(useMoon ? this.moonDir : this.sunDir);
    this._lerpHex(k0.lightCol, k1.lightCol, t, this.lighting.sunLight.color);
    this.lighting.sunLight.intensity = lerp(k0.lightInt, k1.lightInt, t);

    this._lerpHex(k0.hemiSky, k1.hemiSky, t, this.lighting.hemiLight.color);
    this._lerpHex(k0.hemiGnd, k1.hemiGnd, t, this.lighting.hemiLight.groundColor);
    this.lighting.hemiLight.intensity = lerp(k0.hemiInt, k1.hemiInt, t);

    this._lerpHex(k0.fillCol, k1.fillCol, t, this.lighting.fillLight.color);
    this.lighting.fillLight.intensity = lerp(k0.fillInt, k1.fillInt, t);

    // 4. Fog & Renderer Tone Mapping
    this._lerpHex(k0.fogCol, k1.fogCol, t, this.scene.fog.color);
    this.scene.fog.density = lerp(k0.fogDens, k1.fogDens, t);
    this.renderer.toneMappingExposure = lerp(k0.exposure, k1.exposure, t);

    // 5. Switch Pre-Baked PMREM Environment Map without stalling
    const targetEnv = t < 0.5 ? k0.envKey : k1.envKey;
    if (this.envMaps && targetEnv !== this.activeEnvKey) {
      this.scene.environment = this.envMaps[targetEnv];
      this.activeEnvKey = targetEnv;
    }
    this.scene.environmentIntensity = lerp(k0.envInt, k1.envInt, t);

    // 6. Sync Coastal Water Shader Uniforms
    const wu = this.water.uniforms;
    wu.uSunDir.value.copy(this.sunDir);
    wu.uMoonDir.value.copy(this.moonDir);
    wu.uSunColor.value.copy(this.lighting.sunLight.color);
    this._lerpHex(k0.waterDeep, k1.waterDeep, t, wu.uDeepColor.value);
    this._lerpHex(k0.waterShallow, k1.waterShallow, t, wu.uShallowColor.value);
    wu.uSkyHorizon.value.copy(su.uHorizonColor.value);
    wu.uSkyZenith.value.copy(su.uZenithColor.value);
    wu.uFogColor.value.copy(this.scene.fog.color);
    wu.uFogDensity.value = this.scene.fog.density;
    wu.uNightFactor.value = cityLightFactor;

    // 7. Dynamic Building Window & Streetlamp Illumination!
    const m = this.materials;
    m.artDecoFacade.emissiveIntensity = lerp(0.04, 0.84, cityLightFactor);
    m.glassCurtain.emissiveIntensity = lerp(0.03, 0.82, cityLightFactor);
    m.medFacade.emissiveIntensity = lerp(0.04, 0.88, cityLightFactor);
    m.hotelFacade.emissiveIntensity = lerp(0.04, 0.86, cityLightFactor);
    m.shopfront.emissiveIntensity = lerp(0.10, 0.68, cityLightFactor);
    if (m.industrialFacade.emissiveMap) {
      m.industrialFacade.emissiveIntensity = lerp(0.02, 0.78, cityLightFactor);
    }
    m.warmGlow.emissiveIntensity = lerp(0.55, 2.5, cityLightFactor);
    m.beaconRed.emissiveIntensity = lerp(0.95, 2.8, cityLightFactor);

    // Sync cloned landmark glass materials + lighthouse beam + bridge/ferris lights
    if (this.landmarks?.animated) {
      const anim = this.landmarks.animated;
      if (anim.emissiveGlassMats) {
        for (let i = 0; i < anim.emissiveGlassMats.length; i++) {
          anim.emissiveGlassMats[i].emissiveIntensity = lerp(0.04, 1.22, cityLightFactor);
        }
      }
      if (anim.lighthouseBeamMat) {
        anim.lighthouseBeamMat.uniforms.uStrength.value = lerp(0.16, 0.72, cityLightFactor);
      }
      if (anim.ferrisLightMat) {
        anim.ferrisLightMat.emissiveIntensity = lerp(0.15, 3.1, cityLightFactor);
      }
      if (anim.bridgeLightMat) {
        anim.bridgeLightMat.emissiveIntensity = lerp(0.15, 3.4, cityLightFactor);
      }
      if (anim.observatorySlitMat) {
        anim.observatorySlitMat.emissiveIntensity = lerp(0.0, 2.2, cityLightFactor);
      }
    }

    // Instanced streetlamp halos & sidewalk light pools
    this.nightGlow.haloMat.opacity = cityLightFactor * 0.82;
    this.nightGlow.poolMat.opacity = cityLightFactor * 0.68;
    this.nightGlow.group.visible = cityLightFactor > 0.01;
  }

  update(dt, cameraPos, cameraMode) {
    // Manual continuous time scrubbing via - / = or , / .
    if (this._scrubKeys.has('Minus') || this._scrubKeys.has('Comma')) {
      this.hour = (this.hour - dt * 3.8 + 24) % 24;
    } else if (this._scrubKeys.has('Equal') || this._scrubKeys.has('Period')) {
      this.hour = (this.hour + dt * 3.8) % 24;
    } else if (!this.paused) {
      const rate = cameraMode === 'tour' ? this.tourTimeSpeed : this.freeTimeSpeed;
      this.hour = (this.hour + dt * rate) % 24;
    }

    this.applyHour(this.hour);

    // Update pooled local streetlamp PointLights around camera at night
    const cityLightFactor = clamp(smoothstep(0.18, -0.04, this.sunDir.y), 0, 1);
    this.lighting.updateLocalStreetLights(cameraPos, this.lampAnchors, cityLightFactor);
  }

  getPhaseLabel() {
    const h = this.hour;
    if (h >= 5.3 && h < 7.2) return 'Dawn';
    if (h >= 7.2 && h < 11.0) return 'Morning';
    if (h >= 11.0 && h < 15.0) return 'Noon';
    if (h >= 15.0 && h < 17.0) return 'Afternoon';
    if (h >= 17.0 && h < 18.7) return 'Golden Hour';
    if (h >= 18.7 && h < 20.0) return 'Sunset';
    if (h >= 20.0 && h < 21.3) return 'Blue Hour';
    return 'Night';
  }

  getFormattedClock() {
    const totalMin = Math.floor(this.hour * 60);
    const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  getState() {
    return {
      hour: this.hour,
      clock: this.getFormattedClock(),
      phase: this.getPhaseLabel(),
      nightFactor: this.nightFactor,
      duskFactor: this.duskFactor,
      cityLightFactor: clamp(smoothstep(0.18, -0.04, this.sunDir.y), 0, 1),
      rushHourFactor: this.rushHourFactor,
      paused: this.paused,
    };
  }
}
