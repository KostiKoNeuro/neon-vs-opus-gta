/**
 * Solmara Dynamic 24-Hour Atmospheric Sky Dome (with Sun, Moon, Stars & Volumetric Clouds),
 * Pre-Baked Time-of-Day PMREM Environment Maps, Custom GLSL Coastal Water (with Night City
 * Shoreline Glow Reflections), and Dynamic Sun/Moon Shadow + Local Streetlight Rig.
 */

import * as THREE from 'three';
import { LIGHTING, CITY_META } from './config.js';

export function getSunDirection() {
  const az = THREE.MathUtils.degToRad(LIGHTING.sunAzimuthDeg);
  const el = THREE.MathUtils.degToRad(LIGHTING.sunElevationDeg);
  return new THREE.Vector3(
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    Math.cos(el) * Math.cos(az)
  ).normalize();
}

export function createSkyDome(sunDir) {
  const uniforms = {
    uSunDir: { value: sunDir.clone() },
    uMoonDir: { value: sunDir.clone().negate() },
    uTime: { value: 0 },
    uZenithColor: { value: new THREE.Color(0x266bbd) },
    uMidColor: { value: new THREE.Color(0x73b8e0) },
    uHorizonColor: { value: new THREE.Color(0xf2cca8) },
    uGlowColor: { value: new THREE.Color(0xffb36b) },
    uCloudLitColor: { value: new THREE.Color(0xfff0db) },
    uCloudShadowColor: { value: new THREE.Color(0xb3b3cc) },
    uSunDiscStrength: { value: 1.0 },
    uNightFactor: { value: 0.0 },
    uCityGlowStrength: { value: 0.0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform float uTime;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGlowColor;
      uniform vec3 uCloudLitColor;
      uniform vec3 uCloudShadowColor;
      uniform float uSunDiscStrength;
      uniform float uNightFactor;
      uniform float uCityGlowStrength;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float hash3(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(13.7, 7.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sunD = normalize(uSunDir);
        vec3 moonD = normalize(uMoonDir);
        float sunDot = max(dot(dir, sunD), 0.0);
        float moonDot = max(dot(dir, moonD), 0.0);

        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenithColor, smoothstep(0.22, 0.85, h));

        // Horizon atmospheric scattering & sunset/sunrise warm glow
        float horizBand = pow(1.0 - h, 4.2);
        col += uGlowColor * horizBand * (0.18 + 0.58 * pow(sunDot, 2.0));

        // Warm Mediterranean coastal city light dome near horizon at night (subtle twilight indigo-amber)
        if (uCityGlowStrength > 0.01) {
          float cityDome = pow(1.0 - h, 8.0) * uCityGlowStrength;
          col += vec3(0.28, 0.20, 0.16) * cityDome * 0.42;
        }

        // Solar halo & crisp sun disc
        if (uSunDiscStrength > 0.005) {
          col += uGlowColor * pow(sunDot, 12.0) * 0.45 * uSunDiscStrength;
          col += vec3(1.0, 0.96, 0.88) * smoothstep(0.9982, 0.9995, sunDot) * 2.4 * uSunDiscStrength;
        }

        // Crisp Moon disc, lunar halo & pinpoint twinkling Mediterranean stars at night
        if (uNightFactor > 0.02 && dir.y > 0.0) {
          float moonVis = smoothstep(0.0, 0.14, moonD.y) * uNightFactor;
          // Soft silver-blue lunar glow
          col += vec3(0.42, 0.56, 0.78) * pow(moonDot, 18.0) * 0.34 * moonVis;
          col += vec3(0.75, 0.86, 1.0) * pow(moonDot, 160.0) * 0.55 * moonVis;
          float moonDisc = smoothstep(0.9990, 0.99955, moonDot);
          col = mix(col, vec3(0.95, 0.97, 1.0) * 1.45, moonDisc * moonVis);

          // Smooth circular pinpoint starfield using spherical UV + sub-cell radial distance (ZERO blocky squares!)
          float starFade = smoothstep(0.05, 0.30, dir.y) * uNightFactor;
          vec2 skySph = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0)));

          // Layer 1: bright primary stars
          vec2 uv1 = skySph * vec2(115.0, 115.0);
          vec2 cell1 = floor(uv1);
          vec2 f1 = fract(uv1) - 0.5;
          float r1 = hash(cell1);
          if (r1 > 0.962) {
            vec2 off1 = (vec2(hash(cell1 + 17.3), hash(cell1 + 41.9)) - 0.5) * 0.65;
            float d1 = length(f1 - off1);
            float core1 = smoothstep(0.11, 0.0, d1);
            float twinkle1 = 0.68 + 0.32 * sin(uTime * (2.0 + fract(r1 * 53.7) * 4.0) + r1 * 80.0);
            vec3 tint1 = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.91, 0.76), fract(r1 * 19.3));
            col += tint1 * core1 * (0.45 + 0.85 * smoothstep(0.962, 0.999, r1)) * twinkle1 * starFade;
          }

          // Layer 2: delicate fainter dust stars
          vec2 uv2 = skySph * vec2(210.0, 210.0) + vec2(37.2, 19.4);
          vec2 cell2 = floor(uv2);
          vec2 f2 = fract(uv2) - 0.5;
          float r2 = hash(cell2);
          if (r2 > 0.970) {
            vec2 off2 = (vec2(hash(cell2 + 9.1), hash(cell2 + 63.4)) - 0.5) * 0.65;
            float d2 = length(f2 - off2);
            float core2 = smoothstep(0.12, 0.0, d2);
            col += vec3(0.75, 0.84, 0.98) * core2 * 0.42 * starFade;
          }

          // Subtle diagonal Milky Way shimmer
          float mwAxis = dir.x * 0.65 + dir.z * 0.45 - dir.y * 0.35;
          float mwBand = exp(-(mwAxis * mwAxis) * 9.0);
          float mwTex = fbm(dir.xz * 4.5 + vec2(2.1, -1.3));
          col += vec3(0.08, 0.12, 0.21) * mwBand * mwTex * starFade * 0.62;
        }

        // Drifting volumetric clouds lit by sun or moon
        if (dir.y > 0.03) {
          vec2 cloudUV = dir.xz / (dir.y + 0.18) * 1.45 + vec2(uTime * 0.0045, uTime * 0.0018);
          float c1 = fbm(cloudUV);
          float c2 = fbm(cloudUV * 2.1 - vec2(uTime * 0.003, 0.0));
          float cloudMask = smoothstep(0.47, 0.76, c1 * 0.72 + c2 * 0.28);
          cloudMask *= smoothstep(0.03, 0.20, dir.y) * smoothstep(0.95, 0.45, dir.y);

          float lightBias = mix(sunDot, moonDot * 0.75, uNightFactor);
          vec3 cloudLit = mix(uCloudLitColor, uGlowColor * 1.05, pow(sunDot, 2.0) * (1.0 - uNightFactor));
          vec3 cloudCol = mix(uCloudShadowColor, cloudLit, smoothstep(0.30, 0.82, c2 + lightBias * 0.35));
          float cloudOpacity = mix(0.70, 0.44, uNightFactor);
          col = mix(col, cloudCol, cloudMask * cloudOpacity);
        }

        if (dir.y < 0.0) {
          col = mix(uHorizonColor, uHorizonColor * 0.68, clamp(-dir.y * 4.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 20), skyMat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

function bakeSingleSkyEnv(pmrem, config) {
  const envScene = new THREE.Scene();
  const sky = createSkyDome(config.sunDir);
  sky.uniforms.uZenithColor.value.setHex(config.zenith);
  sky.uniforms.uMidColor.value.setHex(config.mid);
  sky.uniforms.uHorizonColor.value.setHex(config.horizon);
  sky.uniforms.uGlowColor.value.setHex(config.glow);
  sky.uniforms.uCloudLitColor.value.setHex(config.cloudLit);
  sky.uniforms.uCloudShadowColor.value.setHex(config.cloudShadow);
  sky.uniforms.uSunDiscStrength.value = config.sunDisc;
  sky.uniforms.uNightFactor.value = config.night;
  sky.uniforms.uCityGlowStrength.value = config.night;
  sky.mesh.scale.setScalar(0.05);
  envScene.add(sky.mesh);

  const envRT = pmrem.fromScene(envScene, 0.04);
  sky.mesh.geometry.dispose();
  sky.mesh.material.dispose();
  return envRT.texture;
}

export function bakeSkyEnvironment(renderer, sunDir) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const tex = bakeSingleSkyEnv(pmrem, {
    sunDir,
    zenith: 0x266bbd,
    mid: 0x73b8e0,
    horizon: 0xf2cca8,
    glow: 0xffb36b,
    cloudLit: 0xfff0db,
    cloudShadow: 0xb3b3cc,
    sunDisc: 1.0,
    night: 0.0,
  });
  pmrem.dispose();
  return tex;
}

/** Pre-bake 3 PMREM environment cubemaps (day, sunset, night) once at startup for zero-stutter transitions! */
export function bakeTimeOfDayEnvironments(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const day = bakeSingleSkyEnv(pmrem, {
    sunDir: new THREE.Vector3(-0.35, 0.86, 0.36).normalize(),
    zenith: 0x1e66bd,
    mid: 0x5caae3,
    horizon: 0xcbe5f2,
    glow: 0xfff0d4,
    cloudLit: 0xffffff,
    cloudShadow: 0xbccad6,
    sunDisc: 1.0,
    night: 0.0,
  });

  const sunset = bakeSingleSkyEnv(pmrem, {
    sunDir: new THREE.Vector3(-0.82, 0.16, 0.55).normalize(),
    zenith: 0x223d6e,
    mid: 0x6f6c8c,
    horizon: 0xf29f6d,
    glow: 0xff8040,
    cloudLit: 0xffc694,
    cloudShadow: 0x6c6582,
    sunDisc: 1.0,
    night: 0.12,
  });

  const night = bakeSingleSkyEnv(pmrem, {
    sunDir: new THREE.Vector3(0.5, -0.5, -0.5).normalize(),
    zenith: 0x071021,
    mid: 0x102240,
    horizon: 0x1e3554,
    glow: 0x45608a,
    cloudLit: 0x3b4f70,
    cloudShadow: 0x141f33,
    sunDisc: 0.0,
    night: 1.0,
  });

  pmrem.dispose();
  return { day, sunset, night };
}

/**
 * Custom GLSL Animated Mediterranean Harbor & Canal Water.
 * Supports full 24-hour sun/moon specular tracks AND shimmering golden/aquamarine
 * city-light reflections along the bayfront, canal, bridge & pier at night!
 */
export function createCoastalWater(sunDir) {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: sunDir.clone() },
    uMoonDir: { value: sunDir.clone().negate() },
    uSunColor: { value: new THREE.Color(0xffe1ad) },
    uMoonColor: { value: new THREE.Color(0x9ec0ed) },
    uDeepColor: { value: new THREE.Color(0x0f5773) },
    uShallowColor: { value: new THREE.Color(0x28abb0) },
    uSkyHorizon: { value: new THREE.Color(0xbad2dc) },
    uSkyZenith: { value: new THREE.Color(0x3a82bd) },
    uFogColor: { value: new THREE.Color(LIGHTING.fogColor) },
    uFogDensity: { value: LIGHTING.fogDensity },
    uNightFactor: { value: 0.0 },
  };

  const waterMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float swell = sin(wp.x * 0.045 + uTime * 1.1) * cos(wp.z * 0.038 + uTime * 0.85) * 0.06;
        wp.y += swell;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform vec3 uSunColor;
      uniform vec3 uMoonColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uNightFactor;

      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float waveHeight(vec2 p, float t, float detailFade) {
        float w = 0.0;
        w += noise(p * 0.15 + vec2(t * 0.30, t * 0.20)) * 0.62;
        w += noise(p * 0.36 - vec2(t * 0.38, -t * 0.26)) * 0.28 * detailFade;
        w += noise(p * 0.85 + vec2(t * 0.60, -t * 0.45)) * 0.10 * detailFade * detailFade;
        return w;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float dist = length(cameraPosition - vWorldPos);
        float detailFade = smoothstep(750.0, 65.0, dist);
        float normalAmp = mix(0.05, 0.42, detailFade);

        float eps = mix(1.4, 0.45, detailFade);
        float hC = waveHeight(p, uTime, detailFade);
        float hX = waveHeight(p + vec2(eps, 0.0), uTime, detailFade);
        float hZ = waveHeight(p + vec2(0.0, eps), uTime, detailFade);
        vec3 N = normalize(vec3((hC - hX) * normalAmp, 1.0, (hC - hZ) * normalAmp));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 M = normalize(uMoonDir);

        float inCanal = step(-104.0, p.x) * step(p.x, -64.0) * step(-280.0, p.y) * step(p.y, 165.0);
        float inBeachCove = smoothstep(-430.0, -370.0, p.x) * smoothstep(-110.0, -165.0, p.x)
                          * smoothstep(285.0, 195.0, p.y);
        float nearCity = smoothstep(540.0, 150.0, length(p - vec2(0.0, 160.0)));
        float shallowFactor = clamp(max(max(inCanal * 0.92, inBeachCove * 0.95), nearCity * 0.45), 0.0, 1.0);

        vec3 waterBody = mix(uDeepColor, uShallowColor, shallowFactor);

        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndv, 0.0), 4.0);
        vec3 R = reflect(-V, N);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.45, max(R.y, 0.0)));

        float sunAbove = smoothstep(-0.04, 0.14, L.y);
        float moonAbove = smoothstep(-0.04, 0.14, M.y) * uNightFactor;
        skyRefl += uSunColor * pow(max(dot(R, L), 0.0), 10.0) * 0.45 * sunAbove;
        skyRefl += uMoonColor * pow(max(dot(R, M), 0.0), 18.0) * 0.35 * moonAbove;

        float reflAmt = mix(0.14 + fresnel * 0.68, 0.14 + fresnel * 0.38, inCanal);
        vec3 col = mix(waterBody, skyRefl, clamp(reflAmt, 0.0, 0.85));

        // Sparkling solar & lunar specular glints
        vec3 hsRaw = L + V;
        vec3 Hs = dot(hsRaw, hsRaw) > 1e-6 ? normalize(hsRaw) : N;
        float sunSpec = (pow(max(dot(N, Hs), 0.0), 180.0) * 1.9 * detailFade + pow(max(dot(N, Hs), 0.0), 28.0) * 0.25) * sunAbove;
        col += uSunColor * sunSpec;

        if (moonAbove > 0.01) {
          vec3 hmRaw = M + V;
          vec3 Hm = dot(hmRaw, hmRaw) > 1e-6 ? normalize(hmRaw) : N;
          float moonSpec = (pow(max(dot(N, Hm), 0.0), 190.0) * 0.82 * detailFade + pow(max(dot(N, Hm), 0.0), 36.0) * 0.12) * moonAbove;
          col += uMoonColor * moonSpec;
        }

        // Sleek shimmering nighttime city reflections along canal edges, bayfront, bridge & pier!
        if (uNightFactor > 0.04) {
          float fineSpark = pow(max(0.0, 0.5 + 0.5 * sin(p.x * 0.55 + hC * 8.5 + uTime * 2.2) * cos(p.y * 0.45 - uTime * 1.6)), 2.2);
          float canalEdge = inCanal * smoothstep(2.0, 15.0, abs(p.x + 84.0));
          float cityBand = smoothstep(235.0, 148.0, p.y) * smoothstep(-410.0, -340.0, p.x) * smoothstep(450.0, 360.0, p.x);
          float bridgeBand = smoothstep(24.0, 2.0, abs(p.x - 240.0)) * smoothstep(145.0, 165.0, p.y) * smoothstep(370.0, 345.0, p.y);
          float pierBand = smoothstep(34.0, 4.0, abs(p.x + 255.0)) * smoothstep(148.0, 175.0, p.y) * smoothstep(298.0, 265.0, p.y);

          float warmShimmer = (canalEdge * 0.72 + inCanal * 0.14 + cityBand * 0.44 + bridgeBand * 0.48) * (0.28 + fineSpark * 0.95);
          col += vec3(1.0, 0.76, 0.38) * warmShimmer * uNightFactor * (0.16 + fresnel * 0.52);

          // Colorful carnival Ferris wheel shimmer on La Ribera cove!
          vec3 carnivalTint = mix(vec3(1.0, 0.42, 0.36), vec3(0.24, 0.88, 0.92), 0.5 + 0.5 * sin(p.x * 0.18 + uTime * 1.5));
          col += carnivalTint * pierBand * (0.35 + fineSpark * 0.85) * uNightFactor * (0.24 + fresnel * 0.50);
        }

        // Soft animated beach surf foam ribbons along La Ribera cove
        float beachLine = smoothstep(14.0, 0.0, abs(p.y - 203.0)) * inBeachCove;
        float surfWave = smoothstep(0.55, 0.85, sin(p.y * 0.85 - uTime * 2.1 + hC * 3.5) * 0.5 + 0.5);
        vec3 foamColor = mix(vec3(0.96, 0.96, 0.94), vec3(0.32, 0.42, 0.55), uNightFactor);
        col = mix(col, foamColor, beachLine * surfWave * 0.56);

        float alpha = mix(0.95, 0.82, inBeachCove * smoothstep(214.0, 198.0, p.y));

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const waterGeo = new THREE.PlaneGeometry(4200, 4200, 64, 64);
  waterGeo.rotateX(-Math.PI * 0.5);
  const mesh = new THREE.Mesh(waterGeo, waterMat);
  mesh.position.y = CITY_META.waterLevel;
  mesh.renderOrder = 1;

  return { mesh, uniforms };
}

export function setupLighting(scene, sunDir) {
  const sunLight = new THREE.DirectionalLight(LIGHTING.sunColor, LIGHTING.sunIntensity);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1536, 1536);
  const d = 290;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 1150;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.06;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(
    LIGHTING.skyAmbientColor,
    LIGHTING.groundAmbientColor,
    LIGHTING.hemiIntensity
  );
  scene.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(LIGHTING.fillColor, LIGHTING.fillIntensity);
  fillLight.position.copy(sunDir).multiplyScalar(-300);
  fillLight.position.y = 140;
  scene.add(fillLight);

  scene.fog = new THREE.FogExp2(LIGHTING.fogColor, LIGHTING.fogDensity);

  // Pool of 6 local street-level PointLights that dynamically jump to the nearest
  // streetlamps/landmarks around the camera at night so cars & pedestrians catch real warm pools!
  const localLights = [];
  for (let i = 0; i < 6; i++) {
    const pt = new THREE.PointLight(0xffcb82, 0, 34, 1.65);
    pt.castShadow = false;
    pt.position.set(0, -100, 0);
    scene.add(pt);
    localLights.push(pt);
  }

  const lightDir = sunDir.clone();

  function setPrimaryLightDirection(dir) {
    lightDir.copy(dir).normalize();
    // Keep elevation above minimum angle so shadow frustum never degenerates at horizon
    if (lightDir.y < 0.14) {
      lightDir.y = 0.14;
      lightDir.normalize();
    }
    fillLight.position.set(-lightDir.x * 300, 140, -lightDir.z * 300);
  }

  function updateShadowFocus(focusPoint) {
    const snap = 4.0;
    const fx = Math.round(focusPoint.x / snap) * snap;
    const fz = Math.round(focusPoint.z / snap) * snap;
    sunLight.target.position.set(fx, 0, fz);
    sunLight.position.set(fx + lightDir.x * 430, lightDir.y * 430, fz + lightDir.z * 430);
  }

  /** Assign pooled local PointLights to the nearest streetlamps around camera at night */
  let _poolTick = 0;
  function updateLocalStreetLights(cameraPos, lampAnchors, nightFactor) {
    if (nightFactor < 0.04 || !lampAnchors || lampAnchors.length === 0) {
      for (let i = 0; i < localLights.length; i++) localLights[i].intensity = 0;
      return;
    }
    // Re-pick nearest 6 lamps every 6 frames (~10 Hz) to keep CPU negligible
    _poolTick++;
    if (_poolTick % 6 === 1) {
      const nearest = [];
      for (let i = 0; i < lampAnchors.length; i++) {
        const l = lampAnchors[i];
        const dx = l.x - cameraPos.x;
        const dz = l.z - cameraPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 140 * 140) continue;
        if (nearest.length < localLights.length) {
          nearest.push({ l, dSq });
          if (nearest.length === localLights.length) {
            nearest.sort((a, b) => a.dSq - b.dSq);
          }
        } else if (dSq < nearest[nearest.length - 1].dSq) {
          nearest[nearest.length - 1] = { l, dSq };
          nearest.sort((a, b) => a.dSq - b.dSq);
        }
      }
      for (let i = 0; i < localLights.length; i++) {
        if (i < nearest.length) {
          const item = nearest[i].l;
          localLights[i].position.set(item.x, item.y + 5.6, item.z);
          localLights[i].color.setHex(item.color || 0xffc97d);
          localLights[i].userData.active = true;
        } else {
          localLights[i].userData.active = false;
        }
      }
    }

    const strength = nightFactor * 26.0;
    for (let i = 0; i < localLights.length; i++) {
      localLights[i].intensity = localLights[i].userData.active ? strength : 0;
    }
  }

  function setShadowRange(halfSize) {
    if (sunLight.shadow.camera.right === halfSize) return;
    sunLight.shadow.camera.left = -halfSize;
    sunLight.shadow.camera.right = halfSize;
    sunLight.shadow.camera.top = halfSize;
    sunLight.shadow.camera.bottom = -halfSize;
    sunLight.shadow.camera.updateProjectionMatrix();
  }

  updateShadowFocus(new THREE.Vector3(0, 0, 0));

  return {
    sunLight,
    hemiLight,
    fillLight,
    localLights,
    setPrimaryLightDirection,
    updateShadowFocus,
    updateLocalStreetLights,
    setShadowRange,
  };
}
