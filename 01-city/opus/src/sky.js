// Golden-hour sky dome, sun + hemisphere light, direction-aware haze (fog),
// and a PMREM environment captured from the sky for reflections.
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(-0.72, 0.25, 0.69).normalize();

// Shared GLSL for the sky colour; also used by fog so the haze matches the sky.
const SKY_GLSL = /* glsl */`
vec3 vesperSky(vec3 d, vec3 sunDir) {
  float h = d.y;
  float sa = max(dot(d, sunDir), 0.0);
  vec3 zenith = vec3(0.13, 0.22, 0.52);
  vec3 mid = vec3(0.48, 0.48, 0.74);
  vec3 horAway = vec3(0.95, 0.68, 0.62);
  vec3 horSun = vec3(1.25, 0.66, 0.30);
  vec3 hor = mix(horAway, horSun, pow(sa, 2.5));
  vec3 col = mix(hor, mid, smoothstep(0.0, 0.28, h));
  col = mix(col, zenith, smoothstep(0.22, 0.85, h));
  col += vec3(1.0, 0.55, 0.25) * pow(sa, 6.0) * 0.55 * (1.0 - smoothstep(0.0, 0.5, h));
  if (h < 0.0) col = mix(hor, vec3(0.55, 0.42, 0.46), smoothstep(0.0, -0.3, h));
  return col;
}
`;

export function patchFog() {
  // Replace three's fog with a direction-aware, height-attenuated haze that
  // takes its colour from the sky in the viewing direction.
  const s = SUN_DIR;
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
  vec3 fc = vesperSky(normalize(vec3(fdir.x, max(fdir.y, 0.0) * 0.35, fdir.z)), vec3(${s.x.toFixed(4)}, ${s.y.toFixed(4)}, ${s.z.toFixed(4)})) * fogColor;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, fogFactor );
#endif`;
}

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: SUN_DIR.clone() }, time: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform vec3 sunDir; uniform float time; varying vec3 vDir;
      ${SKY_GLSL}
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        vec3 col = vesperSky(d, sunDir);
        float sa = max(dot(d, sunDir), 0.0);
        // clouds: thin streaks on a plane
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.06) * 0.55;
          uv.x += time * 0.003;
          float n = fbm(uv * vec2(1.0, 2.6) + vec2(3.0, 1.0));
          float c = smoothstep(0.47, 0.76, n) * smoothstep(0.0, 0.08, d.y) * (1.0 - smoothstep(0.35, 0.8, d.y));
          vec3 lit = mix(vec3(0.95, 0.55, 0.55), vec3(1.6, 0.85, 0.45), pow(sa, 3.0));
          vec3 shade = vec3(0.45, 0.36, 0.52);
          vec3 cc = mix(shade, lit, smoothstep(0.5, 0.9, n) * 0.6 + 0.4 * pow(sa, 2.0));
          col = mix(col, cc, c * 0.85);
        }
        // sun disc + glow
        col += vec3(1.6, 0.9, 0.5) * pow(sa, 400.0) * 3.0;
        col += vec3(1.0, 0.6, 0.3) * smoothstep(0.9993, 0.9996, sa) * 8.0;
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

export function makeEnvironment(renderer, sky) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  const clone = new THREE.Mesh(sky.geometry, sky.material);
  s.add(clone);
  // dim ground so reflections below the horizon are not too bright
  const ground = new THREE.Mesh(new THREE.CircleGeometry(8000, 32), new THREE.MeshBasicMaterial({ color: 0x3a3036 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -50; s.add(ground);
  const rt = pmrem.fromScene(s, 0, 1, 20000);
  pmrem.dispose();
  return rt.texture;
}
