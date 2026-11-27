// Animated figures built from boxes: the hero (coral jacket) and police officers.
import * as THREE from 'three';
import { MODELS, Character } from './models.js';

const matCache = new Map();
const mat = (c) => { if (!matCache.has(c)) matCache.set(c, new THREE.MeshLambertMaterial({ color: c })); return matCache.get(c); };

function boxGeo(parts) {
  // parts: [w,h,d,x,y,z,color]; merged into one geometry with vertex colours
  const geos = [];
  for (const [w, h, d, x, y, z, c] of parts) {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    geos.push(g);
  }
  const out = new THREE.BufferGeometry();
  let total = 0; for (const g of geos) total += g.attributes.position.count;
  const P = new Float32Array(total * 3), N = new Float32Array(total * 3), C = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return out;
}
const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });

let blobTex = null;
function blobShadow() {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 32; const m = c.getContext('2d');
    const gr = m.createRadialGradient(16, 16, 2, 16, 16, 16); gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); m.fillStyle = gr; m.fillRect(0, 0, 32, 32);
    blobTex = new THREE.CanvasTexture(c);
  }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  sh.position.y = 0.03; sh.renderOrder = 1;
  return sh;
}
// skinned, animated character (stage 4); falls back to the box figure
function makeSkinned(look) {
  const ch = new Character(look.model);
  const root = new THREE.Group();
  root.add(ch.root); root.add(blobShadow());
  if (look.model === 'hero') ch.model.traverse(o => { if (o.isMesh) o.castShadow = true; });
  ch.play('idle');
  root.userData = { char: ch, skinned: true, lastPunch: 0, lastShot: 0 };
  return root;
}
export function makeFigure(look) {
  if (look.model && MODELS.ready && MODELS.chars[look.model]) return makeSkinned(look);
  const { jacket, shirt, pants, skin, hair, shoes, cap } = look;
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const torso = [
    [0.4, 0.13, 0.22, 0, 0.93, 0, pants],
    [0.44, 0.52, 0.25, 0, 1.22, 0, jacket],
    [0.2, 0.3, 0.02, 0, 1.28, 0.125, shirt],
    [0.1, 0.08, 0.1, 0, 1.51, 0, skin],
    [0.22, 0.24, 0.23, 0, 1.64, 0, skin],
    [0.24, 0.09, 0.25, 0, 1.79, -0.01, hair],
  ];
  if (cap) torso.push([0.27, 0.07, 0.3, 0, 1.8, 0.02, cap], [0.22, 0.02, 0.12, 0, 1.77, 0.18, cap]);
  body.add(new THREE.Mesh(boxGeo(torso), vmat));
  const limb = (x, y, parts) => { const g = new THREE.Group(); g.position.set(x, y, 0); g.add(new THREE.Mesh(boxGeo(parts), vmat)); body.add(g); return g; };
  const legL = limb(0.11, 0.9, [[0.17, 0.82, 0.19, 0, -0.41, 0, pants], [0.18, 0.1, 0.28, 0, -0.85, 0.04, shoes]]);
  const legR = limb(-0.11, 0.9, [[0.17, 0.82, 0.19, 0, -0.41, 0, pants], [0.18, 0.1, 0.28, 0, -0.85, 0.04, shoes]]);
  const armL = limb(0.28, 1.44, [[0.13, 0.36, 0.15, 0, -0.17, 0, jacket], [0.11, 0.3, 0.12, 0, -0.5, 0, skin]]);
  const armR = limb(-0.28, 1.44, [[0.13, 0.36, 0.15, 0, -0.17, 0, jacket], [0.11, 0.3, 0.12, 0, -0.5, 0, skin]]);
  // blob shadow
  const c = document.createElement('canvas'); c.width = c.height = 32; const m = c.getContext('2d');
  const gr = m.createRadialGradient(16, 16, 2, 16, 16, 16); gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); m.fillStyle = gr; m.fillRect(0, 0, 32, 32);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  sh.position.y = 0.03; root.add(sh);
  root.userData = { body, legL, legR, armL, armR, phase: 0, punch: 0, fall: 0, aim: 0 };
  return root;
}

// pose: speed (m/s), dt, flags {punch 0..1, fall 0..1, aim 0..1, air}
export function animateFigure(fig, speed, dt, f = {}) {
  const u = fig.userData;
  if (u.skinned) { animateSkinned(u, speed, dt, f); return; }
  u.phase += dt * (speed > 0.2 ? 2.2 + speed * 1.15 : 0);
  const amp = Math.min(1, speed / 6) * (f.air ? 0.3 : 1);
  const s = Math.sin(u.phase);
  u.legL.rotation.x = s * 0.9 * amp; u.legR.rotation.x = -s * 0.9 * amp;
  u.armL.rotation.x = -s * 0.8 * amp; u.armR.rotation.x = s * 0.8 * amp;
  u.armL.rotation.z = 0.06; u.armR.rotation.z = -0.06;
  if (f.aim > 0) { u.armR.rotation.x = -1.5 * f.aim; u.armR.rotation.z = -0.05; }
  if (f.punch > 0) { const k = Math.sin(Math.min(1, f.punch) * Math.PI); u.armR.rotation.x = -1.6 * k; u.body.rotation.y = -0.35 * k; }
  else u.body.rotation.y = 0;
  u.body.position.y = speed > 0.5 && !f.air ? Math.abs(Math.cos(u.phase)) * 0.05 * amp : 0;
  // falling over (knocked down / arrested)
  u.body.rotation.x = -(f.fall || 0) * Math.PI / 2;
  u.body.position.z = -(f.fall || 0) * 0.2;
  if (f.cuffed) { u.armL.rotation.x = 0.5; u.armR.rotation.x = 0.5; u.armL.rotation.z = -0.3; u.armR.rotation.z = 0.3; }
  if (f.hands) { u.armL.rotation.x = -2.9; u.armR.rotation.x = -2.9; }
}

export const HERO_LOOK = { model: 'hero', jacket: 0xe8603c, shirt: 0xf3e6cf, pants: 0x2a3142, skin: 0xd59b74, hair: 0x23170f, shoes: 0xf2f2f0 };
export const COP_LOOK = { model: 'cop', jacket: 0x1d2c52, shirt: 0xc9d3e6, pants: 0x1a2140, skin: 0xc68a62, hair: 0x1a1410, shoes: 0x0d0d0d, cap: 0x141c38 };

// pick the clip for the current state and keep feet in step with the speed
function animateSkinned(u, speed, dt, f) {
  const ch = u.char;
  if ((f.fall || 0) > 0.4) ch.play('die', 0.15);
  else if (f.interact) ch.play('interact', 0.12, 1.6);
  else if (f.punch > 0) { if (u.lastPunch === 0 || f.punch < u.lastPunch) ch.play('punch', 0.08, 1.7, true); }
  else if (f.shot) ch.play('shoot', 0.05, 1.5, true);
  else if (f.hands) ch.play('idle2', 0.3);
  else if (f.air) ch.play('run', 0.2, 0.6);
  else if (speed > 4.6) { ch.play('run', 0.2); ch.speed(Math.max(0.7, speed / 6.2)); }
  else if (speed > 0.35) { ch.play('walk', 0.2); ch.speed(Math.max(0.6, speed / 1.75)); }
  else if (f.aim > 0.5) ch.play('aim', 0.15);
  else if (!(ch.curName === 'shoot' || ch.curName === 'punch' || ch.curName === 'interact') || !ch.cur.isRunning()) ch.play('idle', 0.25);
  u.lastPunch = f.punch || 0;
  ch.update(dt);
}
