// Sky dome with a full day/night palette, sun + hemisphere light, direction-aware
// haze (fog) that takes its colour from the sky, and a PMREM environment that is
// re-captured as the time of day changes.
import * as THREE from 'three';

// golden-hour sun of stage 1 (still the default look at 17:30)
export const SUN_DIR = new THREE.Vector3(-0.72, 0.25, 0.69).normalize();

// Uniforms shared by the sky, the fog of every material and the env capture.
//  uSunDir: direction to the sun (may be below the horizon)
//  uSkyK:   x = day weight, y = golden weight, z = night weight, w = time (s)
export const SKYU = {
  uSunDir: { value: SUN_DIR.clone() },
  uSkyK: { value: new THREE.Vector4(0, 1, 0, 0) },
};

const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir;
uniform vec4 uSkyK;
vec3 vesperSky(vec3 d, vec3 sunDir) {
  float h = d.y;
  vec3 sd = normalize(vec3(sunDir.x, max(sunDir.y, -0.05), sunDir.z));
  float sa = max(dot(d, sd), 0.0);
  float hs = max(h, 0.0);
  // golden hour (stage 1 palette)
  vec3 zenith = vec3(0.13, 0.22, 0.52);
  vec3 mid = vec3(0.48, 0.48, 0.74);
  vec3 horAway = vec3(0.95, 0.68, 0.62);
  vec3 horSun = vec3(1.25, 0.66, 0.30);
  vec3 hor = mix(horAway, horSun, pow(sa, 2.5));
  vec3 g = mix(hor, mid, smoothstep(0.0, 0.28, hs));
  g = mix(g, zenith, smoothstep(0.22, 0.85, hs));
  g += vec3(1.0, 0.55, 0.25) * pow(sa, 6.0) * 0.55 * (1.0 - smoothstep(0.0, 0.5, hs));
  if (h < 0.0) g = mix(hor, vec3(0.55, 0.42, 0.46), smoothstep(0.0, -0.3, h));
  // clear day
  vec3 dz = vec3(0.20, 0.40, 0.80), dm = vec3(0.48, 0.66, 0.92), dh = vec3(0.80, 0.87, 0.95);
  vec3 dc = mix(dh, dm, smoothstep(0.0, 0.25, hs));
  dc = mix(dc, dz, smoothstep(0.2, 0.9, hs));
  dc += vec3(1.0, 0.92, 0.75) * pow(sa, 8.0) * 0.35;
  if (h < 0.0) dc = mix(dh, vec3(0.6, 0.66, 0.72), smoothstep(0.0, -0.3, h));
  // night: deep blue with a warm city glow on the horizon
  vec3 nz = vec3(0.010, 0.016, 0.050), nm = vec3(0.025, 0.035, 0.085), nh = vec3(0.10, 0.075, 0.095);
  vec3 nc = mix(nh, nm, smoothstep(0.0, 0.2, hs));
  nc = mix(nc, nz, smoothstep(0.15, 0.8, hs));
  if (h < 0.0) nc = mix(nh, vec3(0.04, 0.035, 0.05), smoothstep(0.0, -0.3, h));
  return dc * uSkyK.x + g * uSkyK.y + nc * uSkyK.z;
}
`;

export function patchFog() {
  // Replace three's fog with a direction-aware, height-attenuated haze that
  // takes its colour from the sky in the viewing direction.
  THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogDir;\n#endif`;
  THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif`;
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor;\n varying float vFogDepth;\n varying vec3 vFogDir;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif\n${SKY_GLSL}\n#endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  vec3 fdir = normalize(vFogDir);
  float dist = length(vFogDir);
  float wy = cameraPosition.y + vFogDir.y * 0.5;
  float hAtt = mix(1.0, 0.35, smoothstep(0.0, 450.0, wy));
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * dist * dist * hAtt );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, dist );
  #endif
  vec3 fc = vesperSky(normalize(vec3(fdir.x, max(fdir.y, 0.0) * 0.35, fdir.z)), uSunDir) * fogColor;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, fogFactor );
#endif`;
}

// Every material that uses fog needs the shared sky uniforms. Chains any
// onBeforeCompile the material already has.
export function hookSkyUniforms(mat) {
  if (!mat || mat.userData.skyHooked) return;
  mat.userData.skyHooked = true;
  const prev = mat.onBeforeCompile;
  const hasPrev = prev && prev !== THREE.Material.prototype.onBeforeCompile;
  mat.onBeforeCompile = function (shader, r) {
    shader.uniforms.uSunDir = SKYU.uSunDir;
    shader.uniforms.uSkyK = SKYU.uSkyK;
    if (hasPrev) prev.call(this, shader, r);
  };
  const key = 'sky|' + (hasPrev ? prev.toString() : '');
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}
export function hookScene(scene) {
  scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(hookSkyUniforms); });
}

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSunDir: SKYU.uSunDir, uSkyK: SKYU.uSkyK, time: { value: 0 }, uMoon: { value: new THREE.Vector3(0.3, 0.5, -0.8) } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform float time; uniform vec3 uMoon; varying vec3 vDir;
      ${SKY_GLSL}
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float hash3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        vec3 sunDir = uSunDir;
        vec3 col = vesperSky(d, sunDir);
        float sa = max(dot(d, normalize(sunDir)), 0.0);
        float day = uSkyK.x, gold = uSkyK.y, night = uSkyK.z;
        // stars + moon at night
        if (night > 0.01 && d.y > 0.0) {
          vec3 q = d * 260.0; vec3 cell = floor(q);
          float st = hash3(cell);
          float tw = 0.6 + 0.4 * sin(time * (1.5 + st * 3.0) + st * 40.0);
          float star = step(0.9975, st) * smoothstep(0.42, 0.0, length(fract(q) - 0.5)) * tw;
          col += vec3(0.85, 0.9, 1.0) * star * night * smoothstep(0.02, 0.25, d.y) * 1.6;
          float md = dot(d, normalize(uMoon));
          col += vec3(1.0, 0.97, 0.9) * smoothstep(0.99955, 0.9997, md) * 1.6 * night;
          col += vec3(0.25, 0.3, 0.45) * pow(max(md, 0.0), 60.0) * 0.5 * night;
        }
        // clouds: thin streaks on a plane, lit by the sun at dusk, by the city at night
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.06) * 0.55;
          uv.x += time * 0.003;
          float n = fbm(uv * vec2(1.0, 2.6) + vec2(3.0, 1.0));
          float c = smoothstep(0.47, 0.76, n) * smoothstep(0.0, 0.08, d.y) * (1.0 - smoothstep(0.35, 0.8, d.y));
          vec3 litG = mix(vec3(0.95, 0.55, 0.55), vec3(1.6, 0.85, 0.45), pow(sa, 3.0));
          vec3 shadeG = vec3(0.45, 0.36, 0.52);
          vec3 ccG = mix(shadeG, litG, smoothstep(0.5, 0.9, n) * 0.6 + 0.4 * pow(sa, 2.0));
          vec3 ccD = mix(vec3(0.78, 0.82, 0.9), vec3(1.05, 1.04, 1.0), smoothstep(0.5, 0.9, n));
          vec3 ccN = mix(vec3(0.05, 0.05, 0.08), vec3(0.16, 0.12, 0.13), smoothstep(0.5, 0.9, n)) * (1.0 + 0.8 * (1.0 - smoothstep(0.0, 0.3, d.y)));
          vec3 cc = ccD * day + ccG * gold + ccN * night;
          col = mix(col, cc, c * (0.85 - 0.25 * day));
        }
        // sun disc + glow (only when the sun is up)
        float up = smoothstep(-0.04, 0.02, sunDir.y);
        vec3 sunTint = mix(vec3(1.6, 0.9, 0.5), vec3(1.6, 1.5, 1.3), day);
        col += sunTint * pow(sa, 400.0) * 3.0 * up;
        col += mix(vec3(1.0, 0.6, 0.3), vec3(1.2, 1.15, 1.0), day) * smoothstep(0.9993, 0.9996, sa) * 8.0 * up;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export function makeLights(scene) {
  const hemi = new THREE.HemisphereLight(0xc4b4c4, 0x7a5a48, 0.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb070, 4.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.5;
  const sc = sun.shadow.camera; sc.near = 10; sc.far = 4000;
  scene.add(sun); scene.add(sun.target);
  return { hemi, sun };
}

// Environment capture of the current sky. Call again (cheap) when the sky changes.
export class SkyEnvironment {
  constructor(renderer, sky) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.Mesh(sky.geometry, sky.material));
    this.groundMat = new THREE.MeshBasicMaterial({ color: 0x3a3036 });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(8000, 32), this.groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -50; this.scene.add(ground);
    this.rt = null;
  }
  capture(groundColor) {
    if (groundColor) this.groundMat.color.copy(groundColor);
    const old = this.rt;
    this.rt = this.pmrem.fromScene(this.scene, 0, 1, 20000);
    if (old) old.dispose();
    return this.rt.texture;
  }
}
