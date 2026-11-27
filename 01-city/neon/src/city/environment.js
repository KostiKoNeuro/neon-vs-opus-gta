/**
 * Solmara Atmospheric Golden-Hour Sky Dome, Procedural PMREM Environment Map,
 * Anti-Aliased Custom GLSL Coastal Bay & Canal Water, and Shadow Rig.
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
    uTime: { value: 0 },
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
      uniform float uTime;
      varying vec3 vWorldDir;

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
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);

        vec3 zenithCol  = vec3(0.15, 0.42, 0.74);
        vec3 midSkyCol  = vec3(0.45, 0.72, 0.88);
        vec3 horizonCol = vec3(0.95, 0.80, 0.66);
        vec3 warmGlow   = vec3(1.0, 0.70, 0.42);

        vec3 col = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.28, h));
        col = mix(col, zenithCol, smoothstep(0.22, 0.85, h));

        float horizBand = pow(1.0 - h, 4.5);
        col += warmGlow * horizBand * (0.24 + 0.52 * pow(sunDot, 2.0));

        col += vec3(1.0, 0.84, 0.60) * pow(sunDot, 12.0) * 0.48;
        col += vec3(1.0, 0.96, 0.88) * smoothstep(0.9985, 0.9996, sunDot) * 2.4;

        if (dir.y > 0.03) {
          vec2 cloudUV = dir.xz / (dir.y + 0.18) * 1.45 + vec2(uTime * 0.0045, uTime * 0.0018);
          float c1 = fbm(cloudUV);
          float c2 = fbm(cloudUV * 2.1 - vec2(uTime * 0.003, 0.0));
          float cloudMask = smoothstep(0.47, 0.76, c1 * 0.72 + c2 * 0.28);
          cloudMask *= smoothstep(0.03, 0.20, dir.y) * smoothstep(0.95, 0.45, dir.y);

          vec3 cloudShadow = vec3(0.70, 0.70, 0.80);
          vec3 cloudLit = mix(vec3(1.0, 0.94, 0.86), vec3(1.0, 0.78, 0.56), pow(sunDot, 2.0));
          vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.32, 0.82, c2 + sunDot * 0.35));
          col = mix(col, cloudCol, cloudMask * 0.72);
        }

        if (dir.y < 0.0) {
          col = mix(horizonCol, vec3(0.76, 0.68, 0.62), clamp(-dir.y * 4.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 20), skyMat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

export function bakeSkyEnvironment(renderer, sunDir) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const sky = createSkyDome(sunDir);
  sky.mesh.scale.setScalar(0.05);
  envScene.add(sky.mesh);

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  sky.mesh.geometry.dispose();
  sky.mesh.material.dispose();
  return envRT.texture;
}

/**
 * Custom GLSL Animated Mediterranean Harbor & Canal Water.
 * Distance-attenuated wave normals eliminate distant shimmer aliasing while keeping
 * rich turquoise canals, golden sunset specular glints, and beach surf foam!
 */
export function createCoastalWater(sunDir) {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: sunDir.clone() },
    uSunColor: { value: new THREE.Color(0xffe1ad) },
    uDeepColor: { value: new THREE.Color(0x0f5773) },
    uShallowColor: { value: new THREE.Color(0x28abb0) },
    uSkyHorizon: { value: new THREE.Color(0xbad2dc) },
    uSkyZenith: { value: new THREE.Color(0x3a82bd) },
    uFogColor: { value: new THREE.Color(LIGHTING.fogColor) },
    uFogDensity: { value: LIGHTING.fogDensity },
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
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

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
        // Smooth distance anti-aliasing eliminates noisy high-frequency grazing shimmer!
        float detailFade = smoothstep(750.0, 65.0, dist);
        float normalAmp = mix(0.05, 0.42, detailFade);

        float eps = mix(1.4, 0.45, detailFade);
        float hC = waveHeight(p, uTime, detailFade);
        float hX = waveHeight(p + vec2(eps, 0.0), uTime, detailFade);
        float hZ = waveHeight(p + vec2(0.0, eps), uTime, detailFade);
        vec3 N = normalize(vec3((hC - hX) * normalAmp, 1.0, (hC - hZ) * normalAmp));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float inCanal = step(-104.0, p.x) * step(p.x, -64.0) * step(-280.0, p.y) * step(p.y, 165.0);
        float inBeachCove = smoothstep(-430.0, -370.0, p.x) * smoothstep(-110.0, -165.0, p.x)
                          * smoothstep(285.0, 195.0, p.y);
        float nearCity = smoothstep(540.0, 150.0, length(p - vec2(0.0, 160.0)));
        float shallowFactor = clamp(max(max(inCanal * 0.92, inBeachCove * 0.95), nearCity * 0.45), 0.0, 1.0);

        vec3 waterBody = mix(uDeepColor, uShallowColor, shallowFactor);

        // Crisp Mediterranean Fresnel blending turquoise water with cerulean-gold sky
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 4.0);
        vec3 R = reflect(-V, N);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.45, max(R.y, 0.0)));
        float reflSun = max(dot(R, L), 0.0);
        skyRefl += uSunColor * pow(reflSun, 10.0) * 0.45;

        // Keep canals vivid turquoise even at low street grazing angles!
        float reflAmt = mix(0.14 + fresnel * 0.68, 0.14 + fresnel * 0.36, inCanal);
        vec3 col = mix(waterBody, skyRefl, clamp(reflAmt, 0.0, 0.85));

        // Sparkling golden solar shimmer path
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 180.0) * 1.9 * detailFade + pow(max(dot(N, H), 0.0), 28.0) * 0.25;
        col += uSunColor * spec;

        // Soft animated beach surf foam ribbons along La Ribera cove
        float beachLine = smoothstep(14.0, 0.0, abs(p.y - 203.0)) * inBeachCove;
        float surfWave = smoothstep(0.55, 0.85, sin(p.y * 0.85 - uTime * 2.1 + hC * 3.5) * 0.5 + 0.5);
        col = mix(col, vec3(0.96, 0.96, 0.94), beachLine * surfWave * 0.58);

        float alpha = mix(0.95, 0.82, inBeachCove * smoothstep(214.0, 198.0, p.y));

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const waterGeo = new THREE.PlaneGeometry(4200, 4200, 96, 96);
  waterGeo.rotateX(-Math.PI * 0.5);
  const mesh = new THREE.Mesh(waterGeo, waterMat);
  mesh.position.y = CITY_META.waterLevel;
  mesh.renderOrder = 1;

  return { mesh, uniforms };
}

export function setupLighting(scene, sunDir) {
  const sunLight = new THREE.DirectionalLight(LIGHTING.sunColor, LIGHTING.sunIntensity);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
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

  const sunOffset = sunDir.clone().multiplyScalar(430);

  function updateShadowFocus(focusPoint) {
    const snap = 4.0;
    const fx = Math.round(focusPoint.x / snap) * snap;
    const fz = Math.round(focusPoint.z / snap) * snap;
    sunLight.target.position.set(fx, 0, fz);
    sunLight.position.set(fx + sunOffset.x, sunOffset.y, fz + sunOffset.z);
  }

  updateShadowFocus(new THREE.Vector3(0, 0, 0));

  return { sunLight, hemiLight, fillLight, updateShadowFocus };
}
