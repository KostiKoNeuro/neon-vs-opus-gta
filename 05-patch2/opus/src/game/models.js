// Ready-made models (stage 4): Kenney Car Kit vehicles and Quaternius animated
import { t } from './i18n.js';
// people (both CC0, see CREDITS.md).
//  - Vehicles are baked into the existing instanced pipeline: the colour atlas is
//    sampled into vertex colours, the body colour becomes the per-instance paint
//    slot, and head/tail lights and police light bars are found by colour and
//    position so the night lighting and sirens keep working.
//  - People are skinned meshes with real animation clips (idle, walk, run,
//    punch, aim, shoot, fall, interact). The hero, police officers and the
//    pedestrians closest to the camera use them; the far crowd stays on the
//    cheap GPU-animated instances.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const MODELS = { ready: false, cars: {}, chars: {}, props: {} };

const CAR_FILES = { sedan: 'sedan', compact: 'hatchback-sports', sport: 'sedan-sports', taxi: 'taxi', police: 'police', van: 'van', truck: 'delivery', suv: 'suv', luxury: 'suv-luxury', race: 'race' };
const CHAR_FILES = { hero: 'Male_Casual_Hoodie', cop: 'Male_Swat', m1: 'Male_Casual_2', m2: 'Male_Suit', m3: 'Male_Worker', m4: 'Male_Beach', f1: 'Female_Casual', f2: 'Female_Formal', f3: 'Female_Worker', f4: 'Female_Punk' };
const PROP_FILES = { cone: 'cars/cone', box: 'cars/box', tire: 'cars/debris-tire', bumper: 'cars/debris-bumper', door: 'cars/debris-door', plate: 'cars/debris-plate-a', plateS: 'cars/debris-plate-small-a', spoiler: 'cars/debris-spoiler-a', stop: 'props/Sign_Stop', noparking: 'props/Sign_NoParking' };

export async function loadModels(status) {
  const loader = new GLTFLoader();
  const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  try {
    status && status(t('load.cars'));
    const carEntries = await Promise.all(Object.entries(CAR_FILES).map(async ([k, f]) => [k, await load(`assets/cars/${f}.glb`)]));
    const atlas = await atlasSampler(carEntries[0][1]);
    for (const [k, g] of carEntries) MODELS.cars[k] = { gltf: g, atlas };
    const propEntries = await Promise.all(Object.entries(PROP_FILES).map(async ([k, f]) => [k, await load(`assets/${f}.glb`)]));
    for (const [k, g] of propEntries) MODELS.props[k] = g;
    status && status(t('load.people'));
    const charEntries = await Promise.all(Object.entries(CHAR_FILES).map(async ([k, f]) => [k, await load(`assets/people/${f}.glb`)]));
    for (const [k, g] of charEntries) {
      const clips = {};
      for (const c of g.animations) clips[c.name.split('|').pop()] = c;
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene);
      const h = box.max.y - box.min.y;
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; if (o.material) { const m = o.material; m.roughness = 0.75; m.metalness = 0; if (m.color && m.emissive) m.emissive.copy(m.color).multiplyScalar(0.09); } } });
      MODELS.chars[k] = { scene: g.scene, clips, scale: 1.78 / (h || 1.78) };
    }
    MODELS.ready = true;
  } catch (e) {
    console.warn('Model loading failed, using built-in shapes:', e.message);
    MODELS.ready = false;
  }
  return MODELS;
}

// --------------------------------------------------------------- vehicles --
async function atlasSampler(gltf) {
  let tex = null;
  gltf.scene.traverse(o => { if (o.isMesh && o.material && o.material.map && !tex) tex = o.material.map; });
  if (!tex || !tex.image) return null;
  const img = tex.image, w = img.width, h = img.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const data = x.getImageData(0, 0, w, h).data;
  return { w, h, data, flipY: tex.flipY };
}
function sample(atlas, u, v, out) {
  if (!atlas) { out.setRGB(0.6, 0.6, 0.6); return out; }
  u = u - Math.floor(u); v = v - Math.floor(v);
  const px = Math.min(atlas.w - 1, Math.floor(u * atlas.w)), py = Math.min(atlas.h - 1, Math.floor((atlas.flipY ? 1 - v : v) * atlas.h));
  const i = (py * atlas.w + px) * 4;
  out.setRGB(atlas.data[i] / 255, atlas.data[i + 1] / 255, atlas.data[i + 2] / 255, THREE.SRGBColorSpace);
  return out;
}

// Bake a Kenney car into one geometry with position/normal/color/aLamp, scaled to length L.
// Returns { geo, W, H } (real width and height after scaling).
export function carGeometry(type, L, opts = {}) {
  const M = MODELS.cars[type]; if (!M) return null;
  const root = M.gltf.scene; root.updateMatrixWorld(true);
  const parts = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    parts.push(g);
  });
  const geo = mergeGeometries(parts);
  geo.computeBoundingBox();
  let bb = geo.boundingBox;
  const sz = new THREE.Vector3(); bb.getSize(sz);
  // the long axis is the car's length
  if (sz.x > sz.z) geo.rotateY(Math.PI / 2);
  geo.computeBoundingBox(); bb = geo.boundingBox; bb.getSize(sz);
  const s = L / sz.z;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  // Kenney cars are toy-proportioned: stretch them to real-world width/height
  const sx = opts.W ? opts.W / sz.x : s, sy = opts.H ? opts.H / sz.y : s;
  geo.scale(sx, sy, s);
  const pos = geo.attributes.position, uv = geo.attributes.uv, n = pos.count;
  const col = new Float32Array(n * 3), lamp = new Float32Array(n);
  const c = new THREE.Color(), hsl = {};
  const W = sz.x * sx, H = sz.y * sy;
  // first pass: colours + a hue histogram of the saturated body panels.
  // Kenney's atlas shades the body with a gradient, so the paint is found by hue.
  const hue = new Float32Array(n), sat = new Float32Array(n), lig = new Float32Array(n);
  const bins = new Float32Array(24);
  for (let i = 0; i < n; i++) {
    sample(M.atlas, uv.getX(i), uv.getY(i), c);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    c.getHSL(hsl); hue[i] = hsl.h; sat[i] = hsl.s; lig[i] = hsl.l;
    if (hsl.s > 0.3 && hsl.l > 0.06 && hsl.l < 0.85 && pos.getY(i) > H * 0.3) bins[Math.min(23, hsl.h * 24 | 0)]++;
  }
  let pb = 0; for (let k = 1; k < 24; k++) if (bins[k] > bins[pb]) pb = k;
  const paintHue = (pb + 0.5) / 24;
  const isPaint = (i) => { if (sat[i] < 0.25 || lig[i] < 0.04 || lig[i] > 0.9) return false; let d = Math.abs(hue[i] - paintHue); d = Math.min(d, 1 - d); return d < 0.07; };
  // brightness of the paint, so the gradient shading survives as grey levels
  let pl = 0, pn = 0; for (let i = 0; i < n; i++) if (isPaint(i)) { pl += 0.3 * col[i * 3] + 0.6 * col[i * 3 + 1] + 0.1 * col[i * 3 + 2]; pn++; }
  const plum = pn ? pl / pn : 0.5;
  // orientation: headlights (bright, near an end, low) vs tail lights (red)
  let redZ = 0, redN = 0;
  for (let i = 0; i < n; i++) {
    const r = col[i * 3], g = col[i * 3 + 1], b = col[i * 3 + 2], z = pos.getZ(i);
    if (r > 0.45 && g < 0.12 && b < 0.12 && Math.abs(z) > L * 0.4) { redZ += z; redN++; }
  }
  const flip = redN > 0 && redZ / redN > 0;
  if (flip) { geo.rotateY(Math.PI); }
  for (let i = 0; i < n; i++) {
    const r = col[i * 3], g = col[i * 3 + 1], b = col[i * 3 + 2], y = pos.getY(i), z = pos.getZ(i);
    let L0 = -1;
    const lum = 0.3 * r + 0.6 * g + 0.1 * b;
    if (opts.paint !== false && pn > 50 && isPaint(i)) { L0 = 0; const k = Math.min(1.15, Math.max(0.35, lum / plum)); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
    if (z > L * 0.4 && lum > 0.7 && y < H * 0.75) L0 = 1;
    else if (z < -L * 0.4 && r > 0.45 && g < 0.2 && b < 0.2) L0 = 2;
    if (opts.police && y > H * 0.86) { if (r > 0.5 && g < 0.3 && b < 0.3) L0 = 5; else if (b > 0.45 && r < 0.3) L0 = 6; }
    if (opts.taxi && y > H * 0.86 && r > 0.7 && g > 0.6 && b < 0.4) L0 = 4;
    lamp[i] = L0;
  }
  geo.deleteAttribute('uv');
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aLamp', new THREE.BufferAttribute(lamp, 1));
  geo.computeBoundingSphere();
  return { geo, W, H };
}

// static prop -> merged geometry with baked colours (for instancing)
export function propGeometry(key, size) {
  const g0 = MODELS.props[key]; if (!g0) return null;
  const root = g0.scene; root.updateMatrixWorld(true);
  const parts = [];
  const atlas = MODELS.cars.sedan ? MODELS.cars.sedan.atlas : null;
  const c = new THREE.Color();
  root.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    for (let i = 0; i < n; i++) {
      if (m && m.map && g.attributes.uv) sample(atlas, g.attributes.uv.getX(i), g.attributes.uv.getY(i), c);
      else c.copy(m && m.color ? m.color : c.setRGB(0.7, 0.7, 0.7));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  });
  const geo = mergeGeometries(parts);
  geo.computeBoundingBox();
  const bb = geo.boundingBox, sz = new THREE.Vector3(); bb.getSize(sz);
  const s = size ? size / Math.max(sz.x, sz.y, sz.z) : 1;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); geo.scale(s, s, s);
  geo.computeBoundingSphere();
  return geo;
}

// --------------------------------------------------------------- characters --
const ALIAS = { idle: 'Idle', walk: 'Walk', run: 'Run', punch: 'Punch_Right', aim: 'Idle_Gun_Pointing', shoot: 'Gun_Shoot', die: 'Death', hit: 'HitRecieve', interact: 'Interact', wave: 'Wave', roll: 'Roll', idle2: 'Idle_Neutral' };
export class Character {
  constructor(kind) {
    const A = MODELS.chars[kind];
    this.kind = kind;
    this.root = new THREE.Group();
    this.model = SkeletonUtils.clone(A.scene);
    this.model.scale.setScalar(A.scale);
    this.root.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const [k, n] of Object.entries(ALIAS)) if (A.clips[n]) this.actions[k] = this.mixer.clipAction(A.clips[n]);
    for (const k of ['punch', 'shoot', 'interact', 'hit', 'roll']) if (this.actions[k]) { this.actions[k].setLoop(THREE.LoopOnce); this.actions[k].clampWhenFinished = true; }
    if (this.actions.die) { this.actions.die.setLoop(THREE.LoopOnce); this.actions.die.clampWhenFinished = true; }
    this.cur = null; this.curName = '';
  }
  play(name, fade = 0.18, speed = 1, restart = false) {
    const a = this.actions[name] || this.actions.idle;
    if (!a) return;
    a.timeScale = speed;
    if (this.curName === name && !restart) return;
    a.reset(); a.setEffectiveWeight(1); a.play();
    if (this.cur && this.cur !== a) a.crossFadeFrom(this.cur, fade, false);
    this.cur = a; this.curName = name;
  }
  speed(s) { if (this.cur) this.cur.timeScale = s; }
  update(dt) { this.mixer.update(dt); }
  set visible(v) { this.root.visible = v; }
  get visible() { return this.root.visible; }
}
export const PED_KINDS = ['m1', 'm2', 'm3', 'm4', 'f1', 'f2', 'f3', 'f4'];
