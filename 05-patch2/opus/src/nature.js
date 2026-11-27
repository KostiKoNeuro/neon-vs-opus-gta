// Terrain, sea, trees, street lamps and small scattered props.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RNG, fbm, noise2, smoothstep } from './rng.js';
import { CITY_RECT, WATER_LEVEL, PLATE_TOP, shoreZ, riverX, DOCK_PIERS, T } from './citydata.js';
import { GeoBuilder } from './geo.js';

// ---------------------------------------------------------------- terrain --
function axisCoords(a0, a1, b0, b1, fine, coarse) {
  const out = [];
  for (let v = a0; v < b0; v += coarse) out.push(v);
  for (let v = b0; v < b1; v += fine) out.push(v);
  for (let v = b1; v <= a1; v += coarse) out.push(v);
  return out;
}

export function buildTerrain(city, TX) {
  const xs = axisCoords(-9000, 9000, -2100, 2300, 12, 400);
  const zs = axisCoords(-9000, 9000, -1800, 1400, 12, 400);
  const NX = xs.length, NZ = zs.length;
  const pos = new Float32Array(NX * NZ * 3), col = new Float32Array(NX * NZ * 3), uv = new Float32Array(NX * NZ * 2);
  const hgt = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) hgt[j * NX + i] = city.terrainHeight(xs[i], zs[j]);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, x = xs[i], z = zs[j], h = hgt[k];
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    uv[k * 2] = x / 24; uv[k * 2 + 1] = z / 24;
    const hx = hgt[j * NX + Math.min(NX - 1, i + 1)] - h, hz = hgt[Math.min(NZ - 1, j + 1) * NX + i] - h;
    const dx = xs[Math.min(NX - 1, i + 1)] - x || 1, dz = zs[Math.min(NZ - 1, j + 1)] - z || 1;
    const slope = Math.hypot(hx / dx, hz / dz);
    const n = fbm(x * 0.006, z * 0.006, 3), n2 = noise2(x * 0.05, z * 0.05);
    let c;
    if (h < WATER_LEVEL - 0.3) c = [0.42, 0.40, 0.33];
    else if (h < 2.2 && (z > 540 || Math.hypot(x - 700, z - 1130) < 170)) c = [0.93, 0.83, 0.64];
    else {
      const dry = [0.72, 0.62, 0.38], olive = [0.42, 0.50, 0.25], scrub = [0.30, 0.38, 0.20];
      const t = smoothstep(0.28, 0.62, n);
      c = dry.map((v, q) => v + (olive[q] - v) * t);
      const hi = smoothstep(120, 400, h);
      c = c.map((v, q) => v + (scrub[q] - v) * hi * 0.7);
      const rock = smoothstep(0.45, 0.9, slope);
      c = c.map((v, q) => v + ([0.58, 0.52, 0.46][q] - v) * rock);
      const far = smoothstep(800, 3000, h); c = c.map((v, q) => v + ([0.5, 0.48, 0.5][q] - v) * far);
    }
    const jitter = 0.92 + n2 * 0.16;
    col[k * 3] = c[0] * jitter; col[k * 3 + 1] = c[1] * jitter; col[k * 3 + 2] = c[2] * jitter;
  }
  const idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
  let p = 0;
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1;
    idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: TX.grass, roughness: 1 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true; mesh.castShadow = true; mesh.matrixAutoUpdate = false;
  mesh.name = 'terrain';
  return mesh;
}

export function buildWater(TX, env) {
  const g = new THREE.PlaneGeometry(60000, 60000, 1, 1);
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1500, uv.getY(i) * 1500);
  const n = TX.waterNormal.clone(); n.needsUpdate = true; n.wrapS = n.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({ color: 0x0b3442, roughness: 0.06, metalness: 0.1, normalMap: n, normalScale: new THREE.Vector2(0.22, 0.22), envMap: env, envMapIntensity: 1.25 });
  const m = new THREE.Mesh(g, mat);
  m.position.y = WATER_LEVEL; m.receiveShadow = true; m.name = 'water';
  m.userData.update = (t) => { n.offset.set(t * 0.004, t * 0.0065); };
  return m;
}

// ------------------------------------------------------------------ trees --
function colored(geo, c) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
function blob(r, sx, sy, sz, tx, ty, tz, c) {
  const g = new THREE.IcosahedronGeometry(r, 0);
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); }
  g.scale(sx, sy, sz); g.translate(tx, ty, tz);
  return colored(g, c);
}
function treeGeos() {
  const trunkC = [0.36, 0.26, 0.2];
  const G = {};
  const trunk = (h, r) => colored(new THREE.CylinderGeometry(r * 0.7, r, h, 4, 1, true).translate(0, h / 2, 0), trunkC);
  G.round = mergeGeometries([trunk(3.2, 0.3),
    blob(2.9, 1, 0.85, 1, 0, 5.2, 0, [0.42, 0.6, 0.26]),
    blob(2.0, 1, 1, 1, 1.2, 6.6, 0.6, [0.5, 0.66, 0.3])]);
  G.jacaranda = mergeGeometries([trunk(3.0, 0.3),
    blob(3.2, 1.3, 0.62, 1.3, 0, 5.0, 0, [0.66, 0.5, 0.92]),
    blob(2.2, 1.2, 0.7, 1.2, -1, 6.0, 0.8, [0.76, 0.6, 0.96])]);
  G.cypress = mergeGeometries([trunk(1.2, 0.25),
    colored(new THREE.ConeGeometry(1.15, 10, 6, 1, true).translate(0, 6, 0), [0.2, 0.32, 0.17])]);
  G.pine = mergeGeometries([trunk(7.5, 0.35),
    blob(3.4, 1.7, 0.45, 1.7, 0, 8.6, 0, [0.28, 0.42, 0.2])]);
  // palm: curved trunk + drooping fronds
  {
    const parts = [];
    let x = 0, y = 0;
    const seg = 6, H = 10;
    for (let i = 0; i < seg; i++) {
      const h = H / seg, lean = 0.10 * i;
      const c = new THREE.CylinderGeometry(0.2 + 0.03 * (seg - i - 1), 0.23 + 0.03 * (seg - i), h * 1.04, 5);
      c.translate(x, y + h / 2, 0); parts.push(colored(c, [0.5, 0.4, 0.3]));
      x += lean * h * 0.3; y += h;
    }
    const top = [x, y, 0];
    const fr = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2, L = 4.6;
      const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
      const p0 = top, p1 = [top[0] + dx * L * 0.5, top[1] + 0.6, top[2] + dz * L * 0.5], p2 = [top[0] + dx * L, top[1] - 1.6, top[2] + dz * L];
      const wdt = 0.8;
      fr.push(...p0, ...[p1[0] + px * wdt, p1[1], p1[2] + pz * wdt], ...p1);
      fr.push(...p0, ...p1, ...[p1[0] - px * wdt, p1[1], p1[2] - pz * wdt]);
      fr.push(...p1, ...[p1[0] + px * wdt, p1[1], p1[2] + pz * wdt], ...p2);
      fr.push(...p1, ...p2, ...[p1[0] - px * wdt, p1[1], p1[2] - pz * wdt]);
    }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fr, 3)); fg.computeVertexNormals();
    // fronds are double-sided-ish: add mirrored copy
    const back = fg.clone(); const bp = back.attributes.position.array;
    for (let i = 0; i < bp.length; i += 9) { for (let q = 0; q < 3; q++) { const t = bp[i + 3 + q]; bp[i + 3 + q] = bp[i + 6 + q]; bp[i + 6 + q] = t; } }
    back.computeVertexNormals();
    parts.push(colored(fg, [0.32, 0.5, 0.2]), colored(back, [0.28, 0.44, 0.18]));
    parts.push(colored(new THREE.IcosahedronGeometry(0.5, 0).translate(top[0], top[1] - 0.3, 0), [0.45, 0.36, 0.2]));
    parts.forEach(g => { if (!g.attributes.normal) g.computeVertexNormals(); });
    G.palm = mergeGeometries(parts.map(g => { const q = g.index ? g.toNonIndexed() : g; if (q.attributes.uv) q.deleteAttribute('uv'); return q; }));
  }
  return G;
}

export function buildTrees(city) {
  const rng = new RNG(4242);
  const list = city.trees.slice();
  const villas = city.buildings.filter(b => b.district === 'cresthill');
  // hills: stone pines and cypresses on the natural terrain
  for (let k = 0; k < 11000; k++) {
    const x = rng.range(-2400, 2600), z = rng.range(-2000, 900);
    if (x > CITY_RECT.x0 - 6 && x < CITY_RECT.x1 + 6 && z > CITY_RECT.z0 - 6 && z < CITY_RECT.z1) continue;
    const h = city.terrainHeight(x, z);
    if (h < 1.5 || h > 520) continue;
    const dens = fbm(x * 0.003 + 7, z * 0.003, 3);
    const dc = Math.max(0, Math.max(CITY_RECT.x0 - x, x - CITY_RECT.x1, CITY_RECT.z0 - z));
    const nearCity = 1 + 1.6 * Math.exp(-dc / 350);
    if (rng.next() > (dens - 0.3) * 2.6 * nearCity) continue;
    if (Math.abs(x - riverX(z)) < 34) continue;
    const near = villas.some(b => x > b.x0 - 4 && x < b.x1 + 4 && z > b.z0 - 4 && z < b.z1 + 12);
    if (near) continue;
    list.push({ x, z, y: h - 0.3, kind: rng.chance(0.6) ? 'pine' : 'cypress', s: rng.range(0.8, 1.4) });
  }
  // island palms
  for (let k = 0; k < 60; k++) {
    const a = rng.next() * Math.PI * 2, r = rng.range(20, 110), x = 700 + Math.cos(a) * r, z = 1130 + Math.sin(a) * r;
    const h = city.terrainHeight(x, z); if (h < 1 || Math.hypot(x - 722, z - 1196) < 16 || (Math.abs(x - 700) < 14 && z < 1100)) continue;
    list.push({ x, z, y: h - 0.2, kind: rng.chance(0.6) ? 'palm' : 'pine', s: rng.range(0.8, 1.2) });
  }
  const geos = treeGeos();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const group = new THREE.Group(); group.name = 'trees';
  const buckets = new Map();
  for (const t of list) {
    const k = t.kind + ':' + Math.floor(t.x / 1100) + ',' + Math.floor(t.z / 1100);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(t);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [k, arr] of buckets) {
    const kind = k.split(':')[0];
    const im = new THREE.InstancedMesh(geos[kind], mat, arr.length);
    arr.forEach((t, i) => {
      q.setFromAxisAngle(up, rng.next() * Math.PI * 2);
      const sc = t.s; s.set(sc, sc * rng.range(0.9, 1.1), sc);
      p.set(t.x, t.y, t.z);
      m4.compose(p, q, s); im.setMatrixAt(i, m4);
      const v = rng.range(0.85, 1.12); c.setRGB(v * rng.range(0.94, 1.06), v, v * rng.range(0.94, 1.06));
      im.setColorAt(i, c);
    });
    im.castShadow = true; im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
  }
  return group;
}

// ------------------------------------------------------------------ lamps --
export function buildLamps(city, TX) {
  const lamps = city.lamps;
  const pole = mergeGeometries([
    colored(new THREE.CylinderGeometry(0.09, 0.14, 7, 4, 1, true).translate(0, 3.5, 0), [0.18, 0.2, 0.2]),
    colored(new THREE.BoxGeometry(0.12, 0.12, 1.6).translate(0, 6.95, 0.75), [0.18, 0.2, 0.2]),
  ]);
  const head = new THREE.BoxGeometry(0.5, 0.18, 0.8).translate(0, 6.85, 1.45);
  const poleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.5 });
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.48).multiplyScalar(2.2) });
  const group = new THREE.Group(); group.name = 'lamps';
  const buckets = new Map();
  lamps.forEach(l => { const k = Math.floor(l.x / 1400) + ',' + Math.floor(l.z / 1400); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(l); });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const glowPos = [];
  for (const arr of buckets.values()) {
    const a = new THREE.InstancedMesh(pole, poleMat, arr.length), b = new THREE.InstancedMesh(head, headMat, arr.length);
    arr.forEach((l, i) => {
      const ang = Math.atan2(l.nx, l.nz);
      q.setFromAxisAngle(up, ang); p.set(l.x, PLATE_TOP, l.z);
      m4.compose(p, q, one); a.setMatrixAt(i, m4); b.setMatrixAt(i, m4);
      glowPos.push(l.x + l.nx * 1.45, PLATE_TOP + 6.7, l.z + l.nz * 1.45);
    });
    a.castShadow = true; a.computeBoundingSphere(); b.computeBoundingSphere();
    group.add(a, b);
  }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
  const glow = new THREE.Points(gg, new THREE.PointsMaterial({ map: TX.glow, size: 7, sizeAttenuation: true, color: 0xffc888, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.name = 'lampGlow';
  group.add(glow);
  // warm pools of light on the pavement (visible at dusk and night)
  const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: TX.glow, color: 0xffb060, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const poolMesh = new THREE.InstancedMesh(poolGeo, poolMat, lamps.length);
  lamps.forEach((l, i) => {
    const s = 19;
    m4.makeScale(s, 1, s); m4.setPosition(l.x + l.nx * 2.2, PLATE_TOP + 0.04, l.z + l.nz * 2.2);
    poolMesh.setMatrixAt(i, m4);
  });
  poolMesh.computeBoundingSphere(); poolMesh.renderOrder = 2; poolMesh.visible = false;
  group.add(poolMesh);
  group.userData = { headMat, glowMat: glow.material, glow, poolMat, poolMesh };
  return group;
}

// --------------------------------------------------- beach, docks, pools --
export function buildScatter(city, TX) {
  const rng = new RNG(99);
  const group = new THREE.Group(); group.name = 'scatter';
  // beach umbrellas
  const ug = mergeGeometries([
    colored(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 4).translate(0, 1.2, 0), [0.9, 0.9, 0.9]),
    colored(new THREE.ConeGeometry(1.5, 0.6, 8, 1, true).translate(0, 2.5, 0), [1, 1, 1]),
  ]);
  const umb = [];
  for (let x = -140; x < 1440; x += rng.range(5, 9)) {
    if (Math.abs(x - 700) < 25 || Math.abs(x - 200) < 18) continue;
    if (fbm(x * 0.01, 3, 2) < 0.45) continue;
    const sz = shoreZ(x);
    for (let z = 596; z < sz - 22; z += rng.range(6, 10)) if (rng.chance(0.6)) umb.push([x + rng.range(-2, 2), z, city.terrainHeight(x, z)]);
  }
  const umat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  const um = new THREE.InstancedMesh(ug, umat, umb.length);
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  const pal = [0xe8553e, 0xf2c14e, 0x2f9c95, 0xf4f1e8, 0x3b6fb6, 0xe98aa1];
  umb.forEach((u, i) => { m4.makeTranslation(u[0], u[2] - 0.1, u[1]); um.setMatrixAt(i, m4); um.setColorAt(i, c.setHex(pal[i % pal.length])); });
  um.castShadow = true; um.computeBoundingSphere(); group.add(um);

  // shipping containers on the quay apron and piers
  const boxes = [];
  for (let x = -1196; x < -262; x += 13.5) {
    if (((x + 1196) / 13.5 | 0) % 7 === 3) continue;
    for (const z of [595, 598, 601, 604, 607.5, 610.5, 613.5]) {
      if (rng.chance(0.25)) continue;
      const n = rng.int(1, 4);
      for (let k = 0; k < n; k++) boxes.push([x, PLATE_TOP + k * 2.6, z, 0]);
    }
  }
  for (const P of DOCK_PIERS) {
    for (let z = P.z0 + 8; z < P.z1 - 14; z += 13.5) for (let x = P.x0 + 8; x < P.x1 - 8; x += 3) {
      if (Math.abs(x - (P.x0 + P.x1) / 2) < 8 || rng.chance(0.2)) continue;
      const n = rng.int(1, 3);
      for (let k = 0; k < n; k++) boxes.push([x, PLATE_TOP + k * 2.6, z, 1]);
    }
  }
  const cgeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const cmat = new THREE.MeshStandardMaterial({ map: containerTex(), roughness: 0.7, metalness: 0.2 });
  const cm = new THREE.InstancedMesh(cgeo, cmat, boxes.length);
  const cpal = [0xb8402e, 0x2d6a8a, 0xd98a2b, 0x3f7f4e, 0x8a8f94, 0x6b3a5a, 0xc9b24a, 0x1f4f7a];
  const s = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion();
  boxes.forEach((b, i) => {
    if (b[3]) s.set(2.4, 2.55, 12); else s.set(12, 2.55, 2.4);
    p.set(b[0], b[1], b[2]); m4.compose(p, q, s); cm.setMatrixAt(i, m4);
    cm.setColorAt(i, c.setHex(cpal[(rng.next() * cpal.length) | 0]));
  });
  cm.castShadow = cm.receiveShadow = true; cm.computeBoundingSphere(); group.add(cm);

  // villa pools (glowing turquoise at dusk)
  const terr = new GeoBuilder(), water = new GeoBuilder();
  for (const P of city.villaPools) {
    terr.box(P.x0 - 1.5, P.base, P.z0 - 1.5, P.x1 + 1.5, P.y, P.z1 + 1.5, [0.9, 0.86, 0.78], 3);
    water.topRect(P.x0, P.z0, P.x1, P.z1, P.y + 0.02, [1, 1, 1], 4);
  }
  if (!terr.empty) {
    const tm = new THREE.Mesh(terr.build(), new THREE.MeshStandardMaterial({ vertexColors: true, map: TX.paving, roughness: 0.9 }));
    tm.receiveShadow = tm.castShadow = true; group.add(tm);
    const wm = new THREE.Mesh(water.build(), new THREE.MeshStandardMaterial({ color: 0x2aa6b8, emissive: 0x1aa0b0, emissiveIntensity: 0.6, roughness: 0.1 }));
    group.add(wm);
  }
  return group;
}

function containerTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32;
  const m = c.getContext('2d');
  m.fillStyle = '#ddd'; m.fillRect(0, 0, 64, 32);
  for (let x = 0; x < 64; x += 3) { m.fillStyle = 'rgba(0,0,0,0.18)'; m.fillRect(x, 0, 1, 32); }
  m.fillStyle = 'rgba(0,0,0,0.3)'; m.fillRect(0, 0, 64, 2); m.fillRect(0, 30, 64, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export { T };

// ------------------------------------------------- traffic signals, benches --
export function buildStreetFurniture(city) {
  const group = new THREE.Group(); group.name = 'furniture';
  const signals = [];
  for (const n of city.nodes) {
    if (!n.junction || n.degree < 3) continue;
    if (n.edges.every(id => city.edges[id].type === 'alley')) continue;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = n.x + sx * (n.hx + 1.0), z = n.z + sz * (n.hz + 1.0);
      if (city.cellAt(x, z) !== T.SIDEWALK) continue;
      // each pole faces traffic arriving along one axis, alternating around the junction
      const axis = (sx * sz > 0) ? 'x' : 'z';
      signals.push({ node: n.id, x, z, axis, sx, sz });
    }
  }
  city.signals = signals;   // for later stages (phase logic can recolour them)
  const pole = colored(new THREE.CylinderGeometry(0.1, 0.12, 5.2, 4, 1, true).translate(0, 2.6, 0), [0.16, 0.17, 0.18]);
  const head = colored(new THREE.BoxGeometry(0.42, 1.2, 0.36).translate(0, 4.8, 0), [0.12, 0.12, 0.12]);
  const body = mergeGeometries([pole, head]);
  const lamp = new THREE.SphereGeometry(0.13, 6, 4).translate(0, 4.8, 0.2);
  const pm = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), signals.length);
  const lm = new THREE.InstancedMesh(lamp, new THREE.MeshBasicMaterial({ color: 0xffffff }), signals.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const lp = new THREE.Vector3();
  signals.forEach((s, i) => {
    // face towards incoming traffic on its axis
    const ang = s.axis === 'x' ? (s.sz > 0 ? 0 : Math.PI) : (s.sx > 0 ? Math.PI / 2 : -Math.PI / 2);
    q.setFromAxisAngle(up, ang); p.set(s.x, PLATE_TOP, s.z);
    m4.compose(p, q, one); pm.setMatrixAt(i, m4);
    const green = s.axis === 'x';
    lp.set(0, green ? -0.35 : 0.35, 0).applyQuaternion(q);
    m4.compose(p.clone().add(lp), q, one); lm.setMatrixAt(i, m4);
    lm.setColorAt(i, green ? c.setRGB(0.3, 2.2, 0.8) : c.setRGB(2.4, 0.25, 0.15));
  });
  pm.castShadow = true; pm.computeBoundingSphere(); lm.computeBoundingSphere();
  group.add(pm, lm);
  group.userData.signalLamps = lm;
  // benches on the promenade and plazas
  const bench = mergeGeometries([
    colored(new THREE.BoxGeometry(1.8, 0.08, 0.5).translate(0, 0.45, 0), [0.55, 0.38, 0.25]),
    colored(new THREE.BoxGeometry(1.8, 0.4, 0.06).translate(0, 0.75, -0.24), [0.55, 0.38, 0.25]),
    colored(new THREE.BoxGeometry(0.08, 0.45, 0.45).translate(-0.8, 0.22, 0), [0.2, 0.2, 0.2]),
    colored(new THREE.BoxGeometry(0.08, 0.45, 0.45).translate(0.8, 0.22, 0), [0.2, 0.2, 0.2]),
  ]);
  const spots = [];
  for (let x = -140; x < 1450; x += 17) if (Math.abs(x - 700) > 20 && Math.abs(x - 200) > 16) spots.push([x + 8.5, 582, 0]);
  const P = city.landmarks.oldPlaza;
  for (let x = P.x0 + 14; x < P.x1 - 10; x += 12) for (const z of [P.z0 + 12, P.z1 - 12]) if (city.cellAt(x, z) === T.PLAZA) spots.push([x, z, z < (P.z0 + P.z1) / 2 ? Math.PI : 0]);
  const bm = new THREE.InstancedMesh(bench, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), spots.length);
  spots.forEach((s, i) => { q.setFromAxisAngle(up, s[2]); p.set(s[0], PLATE_TOP, s[1]); m4.compose(p, q, one); bm.setMatrixAt(i, m4); });
  bm.castShadow = true; bm.computeBoundingSphere(); group.add(bm);
  return group;
}
