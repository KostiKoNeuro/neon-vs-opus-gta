// Road surfaces, junctions, crosswalks, river bridges and the raised street
// plates (sidewalks / lots / parks) built from the city grid.
import * as THREE from 'three';
import { ChunkedBuilder, GeoBuilder } from './geo.js';
import { T, PLATE_TOP, RIVER, POOL_RECT, WHEEL_PIER, districtAt } from './citydata.js';

export function buildRoads(city, TX) {
  const mk = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.92, ...extra });
  const mats = {
    avenue: mk(TX.roadAvenue), street: mk(TX.roadStreet), alley: mk(TX.cobble, { color: 0xf0e6dc }),
    junction: mk(TX.asphalt), cobbleJ: mk(TX.cobble, { color: 0xf0e6dc }), cross: mk(TX.crosswalk),
    stone: new THREE.MeshStandardMaterial({ vertexColors: true, map: TX.paving, roughness: 0.9 }),
  };
  const B = { avenue: new ChunkedBuilder(), street: new ChunkedBuilder(), alley: new ChunkedBuilder(), junction: new ChunkedBuilder(), cobbleJ: new ChunkedBuilder(), cross: new ChunkedBuilder(), stone: new ChunkedBuilder() };
  const W = [1, 1, 1];
  const { nodes, edges } = city;

  for (const e of edges) {
    if (e.bridge === 'suspension') continue;
    const hw = e.width / 2;
    const s0 = e.trimA + e.cwA, s1 = e.length - e.trimB - e.cwB;
    const mx = (e.x0 + e.x1) / 2, mz = (e.z0 + e.z1) / 2;
    const tgt = B[e.type].at(mx, mz);
    if (e.axis === 'x') {
      const c = e.x0, za = e.z0 + s0, zb = e.z0 + s1;
      if (zb > za) {
        if (e.type === 'alley') tgt.topRect(c - hw, za, c + hw, zb, 0, W, 4);
        else tgt.quad([c - hw, 0, zb], [c + hw, 0, zb], [c + hw, 0, za], [c - hw, 0, za], [[0, zb / 16], [1, zb / 16], [1, za / 16], [0, za / 16]], W, [0, 1, 0]);
      }
      // crosswalks
      for (const [z0, z1, cw] of [[e.z0 + e.trimA, e.z0 + s0, e.cwA], [e.z0 + s1, e.z1 - e.trimB, e.cwB]]) {
        if (!cw) continue;
        B.cross.at(mx, mz).quad([c - hw, 0, z1], [c + hw, 0, z1], [c + hw, 0, z0], [c - hw, 0, z0], [[0, 1], [e.width, 1], [e.width, 0], [0, 0]], W, [0, 1, 0]);
      }
    } else {
      const c = e.z0, xa = e.x0 + s0, xb = e.x0 + s1;
      if (xb > xa) {
        if (e.type === 'alley') tgt.topRect(xa, c - hw, xb, c + hw, 0, W, 4);
        else tgt.quad([xa, 0, c + hw], [xb, 0, c + hw], [xb, 0, c - hw], [xa, 0, c - hw], [[1, xa / 16], [1, xb / 16], [0, xb / 16], [0, xa / 16]], W, [0, 1, 0]);
      }
      for (const [x0, x1, cw] of [[e.x0 + e.trimA, e.x0 + s0, e.cwA], [e.x0 + s1, e.x1 - e.trimB, e.cwB]]) {
        if (!cw) continue;
        B.cross.at(mx, mz).quad([x0, 0, c + hw], [x1, 0, c + hw], [x1, 0, c - hw], [x0, 0, c - hw], [[e.width, 0], [e.width, 1], [0, 1], [0, 0]], W, [0, 1, 0]);
      }
    }
    if (e.bridge === 'river') riverBridge(B.stone.at(mx, mz), e);
  }
  for (const n of nodes) {
    if (n.hx <= 0 || n.hz <= 0) continue;
    const allAlley = n.edges.every(id => edges[id].type === 'alley');
    (allAlley ? B.cobbleJ : B.junction).at(n.x, n.z).topRect(n.x - n.hx, n.z - n.hz, n.x + n.hx, n.z + n.hz, 0, W, 8);
  }

  const group = new THREE.Group(); group.name = 'roads';
  for (const [k, cb] of Object.entries(B)) cb.meshes(mats[k], { cast: k === 'stone', receive: true }).forEach(m => group.add(m));
  return { group, mats };
}

function riverBridge(G, e) {
  const hw = e.width / 2 + e.sidewalk, c = e.z0;
  const xa = RIVER.x0 - 3, xb = RIVER.x1 + 3;
  const stone = [0.78, 0.72, 0.64];
  // deck slab (below the plates/road)
  G.box(xa, -1.4, c - hw - 0.3, xb, -0.02, c + hw + 0.3, stone, 4, false, true);
  // arches: two piers
  for (const px of [RIVER.x0 + 18, RIVER.x1 - 18]) G.box(px - 2, -7, c - hw - 0.6, px + 2, -1.4, c + hw + 0.6, stone, 4, false);
  // parapets
  for (const s of [-1, 1]) {
    const z0 = s < 0 ? c - hw - 0.3 : c + hw - 0.25, z1 = s < 0 ? c - hw + 0.25 : c + hw + 0.3;
    G.box(xa, PLATE_TOP, z0, xb, PLATE_TOP + 1.05, z1, [0.86, 0.8, 0.7]);
    for (let x = xa; x <= xb; x += 9) G.box(x - 0.4, PLATE_TOP, z0 - 0.15, x + 0.4, PLATE_TOP + 1.35, z1 + 0.15, [0.9, 0.84, 0.74]);
  }
}

// ----------------------------------------------------------- plates ----
const KEY_COLORS = {
  1: [0.86, 0.79, 0.70],   // sidewalk
  2: [0.78, 0.72, 0.64],   // meridian lot
  3: [0.84, 0.72, 0.58],   // lantern lot
  4: [0.60, 0.59, 0.57],   // ironwharf
  5: [0.88, 0.82, 0.70],   // strand
  6: [0.50, 0.60, 0.32],   // jacaranda lawn
  7: [0.42, 0.58, 0.28],   // park
  8: [0.90, 0.83, 0.71],   // plaza
  9: [0.64, 0.63, 0.60],   // dock
  10: [0.90, 0.76, 0.60],  // promenade
};
const LOT_KEY = { meridian: 2, lantern: 3, ironwharf: 4, strand: 5, jacaranda: 6 };

export function buildPlates(city, TX) {
  const g = city.grid, Wd = g.W, H = g.H, c = g.cell;
  const key = new Uint8Array(Wd * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < Wd; i++) {
    const k = j * Wd + i, v = g.data[k];
    let kk = 0;
    if (v === T.SIDEWALK) kk = 1;
    else if (v === T.LOT || v === T.BUILDING) kk = LOT_KEY[districtAt(g.x0 + (i + 0.5) * c, g.z0 + (j + 0.5) * c)] || 2;
    else if (v === T.PARK) kk = 7;
    else if (v === T.PLAZA) kk = 8;
    else if (v === T.DOCK) kk = 9;
    else if (v === T.PROMENADE) kk = 10;
    key[k] = kk;
  }
  const used = new Uint8Array(Wd * H);
  const paved = new ChunkedBuilder(1000), grass = new ChunkedBuilder(1000);
  const isPlate = (i, j) => i >= 0 && j >= 0 && i < Wd && j < H && key[j * Wd + i] > 0;
  const top = PLATE_TOP, bot = -2.2;
  const curb = [0.74, 0.71, 0.66];
  for (let j = 0; j < H; j++) for (let i = 0; i < Wd; i++) {
    const k0 = j * Wd + i, kk = key[k0];
    if (!kk || used[k0]) continue;
    let w = 1;
    while (i + w < Wd && key[j * Wd + i + w] === kk && !used[j * Wd + i + w]) w++;
    let h = 1;
    outer: while (j + h < H) {
      for (let q = 0; q < w; q++) { const kq = (j + h) * Wd + i + q; if (key[kq] !== kk || used[kq]) break outer; }
      h++;
    }
    for (let jj = 0; jj < h; jj++) for (let q = 0; q < w; q++) used[(j + jj) * Wd + i + q] = 1;
    const x0 = g.x0 + i * c, z0 = g.z0 + j * c, x1 = x0 + w * c, z1 = z0 + h * c;
    const G = (kk === 6 || kk === 7 ? grass : paved).at((x0 + x1) / 2, (z0 + z1) / 2);
    G.topRect(x0, z0, x1, z1, top, KEY_COLORS[kk], kk === 6 || kk === 7 ? 6 : 4);
    // side faces where the neighbour is not a plate
    const S = paved.at((x0 + x1) / 2, (z0 + z1) / 2);
    const runs = (len, test, emit) => { let s = -1; for (let q = 0; q <= len; q++) { const open = q < len && test(q); if (open && s < 0) s = q; if (!open && s >= 0) { emit(s, q); s = -1; } } };
    const uvw = (a0, a1, y0, y1) => [[a0 / 4, y0 / 4], [a1 / 4, y0 / 4], [a1 / 4, y1 / 4], [a0 / 4, y1 / 4]];
    runs(w, q => !isPlate(i + q, j - 1), (a, b) => S.quad([x0 + b * c, bot, z0], [x0 + a * c, bot, z0], [x0 + a * c, top, z0], [x0 + b * c, top, z0], uvw(a * c, b * c, bot, top), curb, [0, 0, -1]));
    runs(w, q => !isPlate(i + q, j + h), (a, b) => S.quad([x0 + a * c, bot, z1], [x0 + b * c, bot, z1], [x0 + b * c, top, z1], [x0 + a * c, top, z1], uvw(a * c, b * c, bot, top), curb, [0, 0, 1]));
    runs(h, q => !isPlate(i - 1, j + q), (a, b) => S.quad([x0, bot, z0 + a * c], [x0, bot, z0 + b * c], [x0, top, z0 + b * c], [x0, top, z0 + a * c], uvw(a * c, b * c, bot, top), curb, [-1, 0, 0]));
    runs(h, q => !isPlate(i + w, j + q), (a, b) => S.quad([x1, bot, z0 + b * c], [x1, bot, z0 + a * c], [x1, top, z0 + a * c], [x1, top, z0 + b * c], uvw(a * c, b * c, bot, top), curb, [1, 0, 0]));
  }
  const pavedMat = new THREE.MeshStandardMaterial({ map: TX.paving, vertexColors: true, roughness: 0.9 });
  const grassMat = new THREE.MeshStandardMaterial({ map: TX.grass, vertexColors: true, roughness: 1 });
  const group = new THREE.Group(); group.name = 'plates';
  paved.meshes(pavedMat, { cast: false }).forEach(m => group.add(m));
  grass.meshes(grassMat, { cast: false }).forEach(m => group.add(m));

  // reflecting pool in Meridian Gardens
  const pool = new GeoBuilder();
  pool.topRect(POOL_RECT.x0, POOL_RECT.z0, POOL_RECT.x1, POOL_RECT.z1, -0.25, [1, 1, 1], 20);
  const poolMat = new THREE.MeshStandardMaterial({ color: 0x1d4a58, roughness: 0.05, metalness: 0.2, normalMap: TX.waterNormal, normalScale: new THREE.Vector2(0.15, 0.15) });
  const pm = new THREE.Mesh(pool.build(), poolMat); pm.receiveShadow = true; group.add(pm);

  // wooden pier to the Sun Wheel
  const pier = new GeoBuilder(), P = WHEEL_PIER, wood = [0.55, 0.4, 0.28];
  pier.box(P.x0, 0.2, P.z0, P.x1, 0.6, P.z1, wood, 3, true, true);
  for (let z = P.z0 + 6; z < P.z1; z += 8) for (const x of [P.x0 + 1, P.x1 - 1]) pier.box(x - 0.3, -5, z - 0.3, x + 0.3, 0.2, z + 0.3, [0.4, 0.3, 0.22], 3, false);
  for (const x of [P.x0 + 0.1, P.x1 - 0.1]) pier.box(x - 0.1, 0.6, P.z0 + 4, x + 0.1, 1.6, P.z1, [0.9, 0.88, 0.84], 3);
  const pierMesh = new THREE.Mesh(pier.build(), new THREE.MeshStandardMaterial({ vertexColors: true, map: TX.gravel, roughness: 0.9 }));
  pierMesh.castShadow = pierMesh.receiveShadow = true; group.add(pierMesh);
  return { group, poolMat };
}
