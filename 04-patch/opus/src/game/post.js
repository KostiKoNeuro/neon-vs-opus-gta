// Gentle post-processing (stage 4): half-resolution bloom on lights, then a
// colour grade (soft contrast, a warm/cool split, saturation, vignette) and a
// touch of radial blur at speed. Bloom switches off on weak GPUs.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.32 }, uSat: { value: 1.08 }, uSpeed: { value: 0 }, uHurt: { value: 0 }, uNight: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig, uSat, uSpeed, uHurt, uNight; varying vec2 vUv;
    void main() {
      vec2 d = vUv - vec2(0.5, 0.47);
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uSpeed > 0.01) {
        // radial speed blur towards the edges
        vec3 acc = c; float wsum = 1.0;
        for (int i = 1; i <= 4; i++) { float k = float(i) * 0.012 * uSpeed * length(d) * 2.0; acc += texture2D(tDiffuse, vUv - d * k).rgb; wsum += 1.0; }
        c = acc / wsum;
      }
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat);
      // soft S-curve contrast
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
      // split toning: cool shadows, warm highlights (cooler at night)
      vec3 sh = mix(vec3(0.96, 0.99, 1.06), vec3(0.9, 0.97, 1.12), uNight), hi = vec3(1.05, 1.0, 0.93);
      c *= mix(sh, hi, smoothstep(0.15, 0.85, l));
      float v = smoothstep(0.85, 0.2, length(d * vec2(1.25, 1.0)));
      c *= mix(1.0 - uVig, 1.0, v);
      c = mix(c, c * vec3(1.3, 0.55, 0.5), uHurt * (1.0 - v));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
    this.render0 = new RenderPass(scene, camera);
    this.composer.addPass(this.render0);
    const s = renderer.getSize(new THREE.Vector2());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), 0.34, 0.5, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.enabled = true;
    this.resize();
  }
  setBloom(on) { this.bloom.enabled = on; }
  resize() {
    const s = this.renderer.getSize(new THREE.Vector2()), pr = this.renderer.getPixelRatio();
    if (!s.x || !s.y) return;
    this.w = s.x; this.h = s.y;
    this.composer.setPixelRatio(pr);
    this.composer.setSize(s.x, s.y);
  }
  render(dt) {
    const s = this.renderer.getSize(this._v || (this._v = new THREE.Vector2()));
    if (!s.x || !s.y) return;
    if (s.x !== this.w || s.y !== this.h) this.resize();
    this.composer.render(dt);
  }
}
