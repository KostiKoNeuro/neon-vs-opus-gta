// VESPERRA — pure city data generation (no three.js).
// Everything here is plain JS objects so later stages (traffic, people, player)
// can query roads, lots, buildings and terrain without touching rendering code.
//
// Coordinates: metres. +x = east, +z = south (towards the sea), y = up.
// Street level (plates/sidewalks) is y = PLATE_TOP, road surface is y = 0.

import { RNG, fbm, noise2, clamp, lerp, smoothstep } from './rng.js';

export const CELL = 2;                                   // grid resolution (m)
export const GRID = { x0: -1240, z0: -740, x1: 1500, z1: 860 };
export const WATER_LEVEL = -1.5;
export const PLATE_TOP = 0.15;
export const RIVER = { x0: -228, x1: -172, cx: -200 };
export const CITY_RECT = { x0: -1212, x1: 1466, z0: -716, z1: 640 };

// Grid cell types
export const T = {
  VOID: 0, LOT: 1, ROAD: 2, SIDEWALK: 3, WATER: 4, PARK: 5, PLAZA: 6,
  BUILDING: 7, DOCK: 8, PROMENADE: 9, POOL: 10, PIER: 11,
};

export const ROAD_TYPES = {
  avenue: { width: 20, sidewalk: 4, lanesPerDir: 2, speed: 50 },
  street: { width: 12, sidewalk: 3, lanesPerDir: 1, speed: 40 },
  alley:  { width: 8,  sidewalk: 2, lanesPerDir: 1, speed: 25 },
};

export const DISTRICTS = {
  meridian:  { name: 'Meridian', desc: 'Downtown towers' },
  lantern:   { name: 'Lantern Quarter', desc: 'Old town' },
  ironwharf: { name: 'Ironwharf', desc: 'Docklands' },
  strand:    { name: 'Coral Strand', desc: 'Beachfront' },
  jacaranda: { name: 'Jacaranda Heights', desc: 'Garden district' },
  cresthill: { name: 'Cresthill', desc: 'Hillside villas' },
  gull:      { name: 'Gull Island', desc: 'Lighthouse' },
  river:     { name: 'Vesper River', desc: '' },
  sea:       { name: 'Vesper Bay', desc: '' },
};

// Special areas
export const SUNSPIRE = { x: 225, z: -120 };
export const BASILICA = { x: -605, z: -265 };
export const PARK_RECT = { x0: 396, x1: 594, z0: -584, z1: -376 };
export const POOL_RECT = { x0: 450, x1: 540, z0: -496, z1: -464 };
export const PLAZA_OLD = { x0: -690, x1: -520, z0: -332, z1: -198 };
export const SPIRE_PLAZA = { x0: 176, x1: 274, z0: -170, z1: -66 };
export const ISLAND = { x: 700, z: 1130, r: 165 };
export const WHEEL_PIER = { x0: 190, x1: 210, z0: 584, z1: 800 };
export const WHEEL = { x: 200, z: 740, r: 32, hub: 38 };
export const OBSERVATORY = { x: 330, z: -1230 };
export const DOCK_PIERS = [
  { x0: -1080, x1: -1000, z0: 640, z1: 800 },
  { x0: -640, x1: -560, z0: 640, z1: 800 },
];

export function shoreZ(x) {
  if (x < -172) return 640;
  return 690 + 26 * Math.sin(x / 190) + 12 * Math.sin(x / 67 + 1.3);
}

export function riverX(z) {
  if (z > -716) return RIVER.cx;
  return RIVER.cx + 70 * Math.sin((-716 - z) / 220) * smoothstep(-716, -900, z);
}

export function districtAt(x, z) {
  if (Math.hypot(x - ISLAND.x, z - ISLAND.z) < ISLAND.r + 10) return 'gull';
  if (z < -712 || x < -1215 || x > 1468) return (z > 700 ? 'sea' : 'cresthill');
  if (x > RIVER.x0 && x < RIVER.x1 && z < 640) return 'river';
  if ((x < -172 && z > 640) || (x >= -172 && z > shoreZ(x))) return 'sea';
  if (x < -200) return z > 290 ? 'ironwharf' : 'lantern';
  if (z > 290) return 'strand';
  if (x > 700) return 'jacaranda';
  return 'meridian';
}

// Natural terrain height. Inside the city rectangle the terrain sits below the
// street plates (which are separate meshes at PLATE_TOP).
export function terrainHeight(x, z) {
  const inCity = x > CITY_RECT.x0 && x < CITY_RECT.x1 && z > CITY_RECT.z0 && z < CITY_RECT.z1;
  const shore = shoreZ(x);
  let base;
  if (x >= -172 && z > 584 && x < CITY_RECT.x1 + 60) {
    // beach then sea
    if (z < shore) base = lerp(0.1, -1.7, smoothstep(584, shore, z));
    else base = -1.7 - Math.min(12, (z - shore) * 0.07);
  } else if (x < -172 && z > 640) {
    base = -9 - Math.min(5, (z - 640) * 0.03);
  } else if (z > 640) {
    base = -1.7 - Math.min(12, (z - shore) * 0.07);
  } else base = inCity ? -0.6 : 0.1;

  // hills ring (north, west, east)
  const north = smoothstep(-716, -1050, z);
  const sideFade = smoothstep(1050, 560, z);
  const west = smoothstep(-1212, -1520, x) * sideFade;
  const east = smoothstep(1466, 1780, x) * sideFade;
  const ring = Math.max(north, west, east);
  let h = base;
  if (ring > 0) {
    const n = fbm(x * 0.0014 + 3.1, z * 0.0014 - 1.7, 5);
    const far = Math.max(0, -z - 1400) * 0.07 + Math.max(0, Math.abs(x) - 2200) * 0.05;
    const nf = far > 0 ? fbm(x * 0.0006 - 5, z * 0.0006 + 2, 3) : 0;
    const peak = 24 + 190 * n * n * 1.6 + far * (0.4 + nf * 1.2);
    const hill = -6 + ring * (6 + peak) + (noise2(x * 0.02, z * 0.02) - 0.5) * 3 * ring;
    h = Math.max(h, hill);
  }

  // river channel + valley
  if (z < 650) {
    const d = Math.abs(x - riverX(z));
    if (d < 160) {
      const ch = -6;
      if (d < 28) h = Math.min(h, ch);
      else if (z < -716 || !inCity) h = Math.min(h, lerp(ch, h, smoothstep(28, 160, d)));
    }
  }

  // Gull Island
  const di0 = Math.hypot(x - ISLAND.x, z - ISLAND.z);
  const ang = Math.atan2(z - ISLAND.z, x - ISLAND.x);
  const keep = smoothstep(0.35, 0.9, Math.abs(ang + Math.PI / 2));      // no wobble at the bridge landing
  const wob = 1 + keep * (0.34 * (noise2(Math.cos(ang) * 1.6 + 7, Math.sin(ang) * 1.6 + 3) - 0.5) + 0.08 * Math.sin(ang * 3 + 1));
  const di = di0 / wob;
  if (di < ISLAND.r) {
    let ih = di < 100 ? 8 : lerp(8, -12, smoothstep(100, ISLAND.r, di));
    ih += 14 * smoothstep(70, 0, Math.hypot(x - 722, z - 1196));
    ih += (noise2(x * 0.05, z * 0.05) - 0.5) * 1.2 * smoothstep(80, 100, di);
    h = Math.max(h, ih);
  }
  return h;
}

// ---------------------------------------------------------------- roads ----
const snap = (v) => Math.round(v / 2) * 2;

function buildLines(rng) {
  const lines = [];
  const add = (axis, c, a, b, type, o = {}) => {
    const l = { id: lines.length, axis, c: snap(c), a: snap(Math.min(a, b)), b: snap(Math.max(a, b)), type,
      name: o.name || null, droppable: !!o.droppable };
    lines.push(l); return l;
  };
  const covered = (axis, c, a, b, tol) => lines.some(l => l.axis === axis && Math.abs(l.c - c) < tol &&
    Math.min(l.b, b) - Math.max(l.a, a) > 0.5 * (b - a));
  const addD = (axis, c, a, b, type, o) => { if (!covered(axis, snap(c), a, b, o && o.tol || 16)) add(axis, c, a, b, type, o); };

  // Arterials
  add('z', -700, -1200, 1450, 'avenue', { name: 'Crest Road' });
  add('z', -180, -1200, 1450, 'avenue', { name: 'Grand Concourse' });
  add('z', 290, -1200, 1450, 'avenue', { name: 'Marina Avenue' });
  add('z', 560, -154, 1450, 'avenue', { name: 'Strand Promenade' });
  add('z', 580, -1200, -246, 'street', { name: 'Quay Road' });
  add('x', 700, -700, 560, 'avenue', { name: 'Lighthouse Avenue' });
  add('x', 280, -700, 560, 'avenue', { name: 'Sunspire Avenue' });
  add('x', -700, -700, 580, 'avenue', { name: 'The Ronda' });
  add('x', -246, -700, 580, 'street', { name: 'West Embankment' });
  add('x', -154, -700, 560, 'street', { name: 'East Embankment' });
  add('x', -1200, -700, 580, 'street', { name: 'Westgate Road' });
  add('x', 1450, -700, 560, 'street', { name: 'Eastgate Road' });
  add('z', -480, -246, -154, 'street', { name: 'Lantern Bridge' });
  add('z', 60, -246, -154, 'street', { name: 'Ferry Bridge' });

  // Meridian (downtown) — big blocks
  const mx = [-48, 60, 170, 390, 500, 600], mz = [-590, -480, -370, -270, -60, 60, 180];
  for (const x of mx) addD('x', x, -700, 290, 'street', { name: null });
  for (const z of mz) addD('z', z, -154, 700, 'street');
  // Coral Strand — resort blocks
  for (const x of [-10, 130, 410, 550, 840, 980, 1120, 1260]) addD('x', x, 290, 560, 'street');
  addD('z', 425, -154, 1450, 'street', { name: 'Coral Street' });
  // Jacaranda Heights — garden grid
  for (const x of [780, 860, 940, 1020, 1100, 1180, 1270, 1360]) addD('x', x, -700, 290, 'street');
  for (const z of [-620, -540, -460, -380, -290, -100, -20, 60, 140, 215]) addD('z', z, 700, 1450, 'street');
  // Ironwharf — industrial superblocks
  for (const x of [-1040, -880, -540, -400]) addD('x', x, 290, 580, 'street');
  addD('z', 430, -1200, -246, 'street', { name: 'Foundry Street' });

  // Lantern Quarter — dense, irregular old town
  const oxs = [];
  for (let x = -1200 + rng.range(50, 66); x < -280; x += rng.range(48, 68)) oxs.push(x);
  const forcedZ = [-480, -180, 60];
  const ozs = [...forcedZ];
  for (let z = -700 + rng.range(46, 62); z < 255; z += rng.range(46, 64)) {
    if (forcedZ.every(f => Math.abs(f - z) > 26)) ozs.push(z);
  }
  for (const x of oxs) { if (Math.abs(x + 700) > 26 && Math.abs(x + 246) > 30 && Math.abs(x + 1200) > 30) addD('x', x, -700, 290, 'alley', { droppable: true, tol: 20 }); }
  for (const z of ozs) {
    const forced = forcedZ.includes(z);
    if (Math.abs(z + 700) > 26 && Math.abs(z - 290) > 26) addD('z', z, -1200, -246, forced ? 'street' : 'alley', { droppable: !forced, tol: 20 });
  }
  return lines;
}

const VOIDS = [PARK_RECT, PLAZA_OLD];

function buildGraph(lines, rng) {
  const pieces = [];
  for (const l of lines) {
    const cuts = new Set([l.a, l.b]);
    for (const p of lines) {
      if (p.axis === l.axis) continue;
      if (p.c >= l.a - 0.5 && p.c <= l.b + 0.5 && l.c >= p.a - 0.5 && l.c <= p.b + 0.5) cuts.add(p.c);
    }
    const arr = [...cuts].sort((a, b) => a - b);
    for (let i = 0; i < arr.length - 1; i++) {
      if (arr[i + 1] - arr[i] < 1) continue;
      pieces.push({ line: l, axis: l.axis, c: l.c, a: arr[i], b: arr[i + 1] });
    }
  }
  const kept = pieces.filter(p => {
    const mx = p.axis === 'x' ? p.c : (p.a + p.b) / 2;
    const mz = p.axis === 'x' ? (p.a + p.b) / 2 : p.c;
    for (const v of VOIDS) if (mx > v.x0 && mx < v.x1 && mz > v.z0 && mz < v.z1) return false;
    if (p.line.droppable && rng.chance(0.17)) return false;
    return true;
  });

  // nodes & edges
  const nodeMap = new Map();
  let nodes = [], edges = [];
  const getNode = (x, z) => {
    const k = x + ',' + z;
    let n = nodeMap.get(k);
    if (!n) { n = { id: nodes.length, x, z, edges: [] }; nodes.push(n); nodeMap.set(k, n); }
    return n;
  };
  const seen = new Set();
  for (const p of kept) {
    const A = p.axis === 'x' ? getNode(p.c, p.a) : getNode(p.a, p.c);
    const B = p.axis === 'x' ? getNode(p.c, p.b) : getNode(p.b, p.c);
    const k = A.id + '-' + B.id;
    if (seen.has(k)) continue; seen.add(k);
    const e = { id: edges.length, a: A.id, b: B.id, axis: p.axis, type: p.line.type, name: p.line.name, alive: true };
    edges.push(e); A.edges.push(e.id); B.edges.push(e.id);
  }
  // prune dead ends iteratively
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of nodes) {
      const live = n.edges.filter(id => edges[id].alive);
      n.edges = live;
      if (live.length === 1) {
        const e = edges[live[0]]; e.alive = false; changed = true;
        const o = nodes[e.a === n.id ? e.b : e.a];
        o.edges = o.edges.filter(id => id !== e.id); n.edges = [];
      }
    }
  }
  // merge collinear degree-2 nodes of the same road
  for (const n of nodes) {
    if (n.edges.length !== 2) continue;
    const [e1, e2] = n.edges.map(id => edges[id]);
    if (e1.axis !== e2.axis || e1.type !== e2.type || e1.name !== e2.name) continue;
    const o1 = e1.a === n.id ? e1.b : e1.a, o2 = e2.a === n.id ? e2.b : e2.a;
    e1.a = o1; e1.b = o2; e2.alive = false;
    const N2 = nodes[o2]; N2.edges = N2.edges.map(id => (id === e2.id ? e1.id : id));
    n.edges = [];
  }
  // compact
  const liveNodes = nodes.filter(n => n.edges.length > 0);
  const nodeRemap = new Map(); liveNodes.forEach((n, i) => nodeRemap.set(n.id, i));
  const liveEdges = edges.filter(e => e.alive);
  const edgeRemap = new Map(); liveEdges.forEach((e, i) => edgeRemap.set(e.id, i));
  nodes = liveNodes.map((n, i) => ({ id: i, x: n.x, z: n.z, edges: n.edges.map(id => edgeRemap.get(id)) }));
  edges = liveEdges.map((e, i) => ({ id: i, a: nodeRemap.get(e.a), b: nodeRemap.get(e.b), axis: e.axis, type: e.type, name: e.name }));
  return { nodes, edges };
}

function finishGraph(nodes, edges) {
  // orient edges so a -> b goes in +x / +z, add geometry info
  for (const e of edges) {
    let A = nodes[e.a], B = nodes[e.b];
    if ((e.axis === 'x' && A.z > B.z) || (e.axis === 'z' && A.x > B.x)) { const t = e.a; e.a = e.b; e.b = t; A = nodes[e.a]; B = nodes[e.b]; }
    const rt = ROAD_TYPES[e.type];
    e.width = rt.width; e.sidewalk = rt.sidewalk; e.lanesPerDir = rt.lanesPerDir; e.speed = rt.speed;
    e.x0 = A.x; e.z0 = A.z; e.x1 = B.x; e.z1 = B.z;
    e.length = Math.hypot(B.x - A.x, B.z - A.z);
    e.bridge = e.axis === 'z' && Math.min(A.x, B.x) <= RIVER.x0 && Math.max(A.x, B.x) >= RIVER.x1 ? 'river' : null;
    e.district = districtAt((A.x + B.x) / 2 + (e.axis === 'x' ? 3 : 0), (A.z + B.z) / 2 + (e.axis === 'z' ? 3 : 0));
  }
  for (const n of nodes) {
    let wx = 0, wz = 0, sx = 0, sz = 0;
    for (const id of n.edges) {
      const e = edges[id];
      if (e.axis === 'x') { wx = Math.max(wx, e.width); sx = Math.max(sx, e.sidewalk); }
      else { wz = Math.max(wz, e.width); sz = Math.max(sz, e.sidewalk); }
    }
    n.hx = wx / 2; n.hz = wz / 2;          // half extents of the junction box
    n.sx = sx; n.sz = sz;
    n.junction = wx > 0 && wz > 0;
    n.degree = n.edges.length;
  }
  // trims: distance from node centre where the plain road segment starts
  for (const e of edges) {
    const A = nodes[e.a], B = nodes[e.b];
    const cw = e.type === 'alley' ? 3 : 4;
    e.trimA = (e.axis === 'x' ? A.hz : A.hx); e.cwA = A.junction ? cw : 0;
    e.trimB = (e.axis === 'x' ? B.hz : B.hx); e.cwB = B.junction ? cw : 0;
  }
}

// ----------------------------------------------------------------- grid ----
function makeGrid() {
  const W = (GRID.x1 - GRID.x0) / CELL, H = (GRID.z1 - GRID.z0) / CELL;
  return { W, H, cell: CELL, x0: GRID.x0, z0: GRID.z0, data: new Uint8Array(W * H) };
}

export function gridIndex(grid, x, z) {
  const i = Math.floor((x - grid.x0) / grid.cell), j = Math.floor((z - grid.z0) / grid.cell);
  if (i < 0 || j < 0 || i >= grid.W || j >= grid.H) return -1;
  return j * grid.W + i;
}
export function gridGet(grid, x, z) { const k = gridIndex(grid, x, z); return k < 0 ? T.VOID : grid.data[k]; }

function fill(grid, x0, z0, x1, z1, v, pred) {
  const c = grid.cell;
  const i0 = Math.max(0, Math.ceil((x0 - grid.x0) / c - 0.5)), i1 = Math.min(grid.W - 1, Math.floor((x1 - grid.x0) / c - 0.5));
  const j0 = Math.max(0, Math.ceil((z0 - grid.z0) / c - 0.5)), j1 = Math.min(grid.H - 1, Math.floor((z1 - grid.z0) / c - 0.5));
  const d = grid.data;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * grid.W + i;
    if (!pred || pred(d[k])) d[k] = v;
  }
}
function rectAll(grid, x0, z0, x1, z1, v) {
  const c = grid.cell;
  const i0 = Math.ceil((x0 - grid.x0) / c - 0.5), i1 = Math.floor((x1 - grid.x0) / c - 0.5);
  const j0 = Math.ceil((z0 - grid.z0) / c - 0.5), j1 = Math.floor((z1 - grid.z0) / c - 0.5);
  if (i0 < 0 || j0 < 0 || i1 >= grid.W || j1 >= grid.H || i1 < i0 || j1 < j0) return false;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (grid.data[j * grid.W + i] !== v) return false;
  return true;
}

function rasterize(grid, nodes, edges) {
  const isLand = (v) => v !== T.WATER;
  fill(grid, -1200, -700, RIVER.x0, 580, T.LOT);
  fill(grid, RIVER.x1, -700, 1450, 560, T.LOT);
  fill(grid, -1212, 580, RIVER.x0, 640, T.DOCK);
  for (const p of DOCK_PIERS) fill(grid, p.x0, p.z0, p.x1, p.z1, T.DOCK);
  fill(grid, RIVER.x1, 560, 1466, 584, T.PROMENADE);
  fill(grid, RIVER.x0, GRID.z0, RIVER.x1, 640, T.WATER);
  fill(grid, PARK_RECT.x0, PARK_RECT.z0, PARK_RECT.x1, PARK_RECT.z1, T.PARK, v => v === T.LOT);
  fill(grid, PLAZA_OLD.x0, PLAZA_OLD.z0, PLAZA_OLD.x1, PLAZA_OLD.z1, T.PLAZA, v => v === T.LOT);
  fill(grid, SPIRE_PLAZA.x0, SPIRE_PLAZA.z0, SPIRE_PLAZA.x1, SPIRE_PLAZA.z1, T.PLAZA, v => v === T.LOT);
  // sidewalks then roads
  for (const e of edges) {
    if (e.bridge === 'suspension') continue;
    const hw = e.width / 2, s = e.sidewalk;
    if (e.axis === 'x') fill(grid, e.x0 - hw - s, e.z0, e.x0 + hw + s, e.z1, T.SIDEWALK);
    else fill(grid, e.x0, e.z0 - hw - s, e.x1, e.z0 + hw + s, T.SIDEWALK);
  }
  for (const n of nodes) {
    const s = Math.max(n.sx, n.sz);
    fill(grid, n.x - n.hx - s, n.z - n.hz - s, n.x + n.hx + s, n.z + n.hz + s, T.SIDEWALK);
  }
  for (const e of edges) {
    if (e.bridge === 'suspension') continue;
    const hw = e.width / 2;
    if (e.axis === 'x') fill(grid, e.x0 - hw, e.z0, e.x0 + hw, e.z1, T.ROAD);
    else fill(grid, e.x0, e.z0 - hw, e.x1, e.z0 + hw, T.ROAD);
  }
  for (const n of nodes) fill(grid, n.x - n.hx, n.z - n.hz, n.x + n.hx, n.z + n.hz, T.ROAD);
  // pool & park paths
  fill(grid, POOL_RECT.x0, POOL_RECT.z0, POOL_RECT.x1, POOL_RECT.z1, T.POOL);
  fill(grid, (PARK_RECT.x0 + PARK_RECT.x1) / 2 - 3, PARK_RECT.z0, (PARK_RECT.x0 + PARK_RECT.x1) / 2 + 3, PARK_RECT.z1, T.PLAZA, v => v === T.PARK);
  fill(grid, PARK_RECT.x0, -432, PARK_RECT.x1, -426, T.PLAZA, v => v === T.PARK);
  fill(grid, POOL_RECT.x0 - 6, POOL_RECT.z0 - 6, POOL_RECT.x1 + 6, POOL_RECT.z1 + 6, T.PLAZA, v => v === T.PARK);
  fill(grid, POOL_RECT.x0, POOL_RECT.z0, POOL_RECT.x1, POOL_RECT.z1, T.POOL);
  fill(grid, WHEEL_PIER.x0, WHEEL_PIER.z0, WHEEL_PIER.x1, WHEEL_PIER.z1, T.PIER, v => v === T.VOID);
  void isLand;
}

// ------------------------------------------------------------ buildings ----
const PASTELS = [
  [0.93, 0.78, 0.55], [0.86, 0.56, 0.40], [0.92, 0.68, 0.64], [0.95, 0.89, 0.78], [0.70, 0.79, 0.84],
  [0.74, 0.84, 0.72], [0.96, 0.74, 0.42], [0.97, 0.95, 0.92], [0.88, 0.62, 0.52], [0.98, 0.86, 0.66],
];
const HOUSE_COLORS = [
  [0.97, 0.95, 0.92], [0.95, 0.86, 0.70], [0.80, 0.86, 0.90], [0.93, 0.80, 0.78], [0.84, 0.90, 0.80], [0.98, 0.92, 0.80],
];
const HOTEL_COLORS = [
  [0.98, 0.97, 0.95], [0.97, 0.90, 0.84], [0.86, 0.94, 0.94], [0.99, 0.88, 0.80], [0.96, 0.96, 0.90], [0.90, 0.92, 0.98],
];
const METAL_COLORS = [[0.36, 0.52, 0.62], [0.62, 0.34, 0.26], [0.55, 0.58, 0.56], [0.30, 0.45, 0.40], [0.75, 0.66, 0.50]];

const DP = {
  meridian:  { setback: [0, 0], gap: [2, 5], w: [22, 42], d: [26, 44] },
  lantern:   { setback: [0, 1], gap: [0, 0], w: [8, 15], d: [10, 17] },
  jacaranda: { setback: [4, 7], gap: [5, 9], w: [11, 16], d: [11, 15] },
  strand:    { setback: [5, 9], gap: [8, 16], w: [28, 52], d: [24, 36] },
  ironwharf: { setback: [3, 6], gap: [8, 14], w: [36, 74], d: [28, 46] },
};

function makeSpec(district, x0, z0, x1, z1, rng, edgeType) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const w = x1 - x0, d = z1 - z0;
  const b = { x0, z0, x1, z1, district, seed: Math.floor(rng.next() * 1e9) };
  if (district === 'meridian') {
    const dist = Math.hypot(cx - SUNSPIRE.x, (cz - SUNSPIRE.z) * 1.15);
    const core = Math.exp(-Math.pow(dist / 360, 2));
    let h = 16 + 175 * core * rng.range(0.35, 1.0) + rng.range(0, 22);
    if (rng.chance(0.18)) h = rng.range(14, 26);
    b.floorH = 3.6;
    b.floors = Math.max(4, Math.round(h / b.floorH));
    b.h = b.floors * b.floorH + 5;  // + podium
    b.podium = 5;
    const r = rng.next();
    if (b.h > 75) b.style = r < 0.45 ? 'glass' : r < 0.8 ? 'deco' : 'office';
    else b.style = r < 0.25 ? 'glass' : r < 0.6 ? 'office' : r < 0.85 ? 'deco' : 'brick';
    b.tint = b.style === 'glass' ? rng.pick([[0.85, 0.95, 1], [0.8, 0.9, 0.95], [0.95, 0.92, 0.85], [0.75, 0.88, 0.9]]) :
      b.style === 'brick' ? [1, 1, 1] : rng.pick([[1, 0.97, 0.92], [0.95, 0.9, 0.82], [0.88, 0.86, 0.84], [1, 0.93, 0.85]]);
    b.roof = 'flat';
    b.tiers = [];
    if (b.h > 70 && Math.min(w, d) > 22) {
      const n = b.h > 130 ? 2 : 1;
      for (let i = 0; i < n; i++) b.tiers.push({ inset: rng.range(2.5, 5), frac: rng.range(0.55, 0.78) });
    }
    b.crown = b.h > 110 && rng.chance(0.6) ? rng.pick(['spire', 'pyramid', 'fins']) : null;
  } else if (district === 'lantern') {
    b.floorH = 3.4; b.floors = rng.int(2, 5); b.h = b.floors * b.floorH;
    b.style = 'stucco'; b.tint = rng.pick(PASTELS);
    b.roof = rng.chance(0.72) ? 'hip' : 'flat';
    b.podium = 0;
  } else if (district === 'jacaranda') {
    if (edgeType === 'avenue' || rng.chance(0.08)) {
      b.floorH = 3.2; b.floors = rng.int(4, 7); b.style = rng.chance(0.5) ? 'stucco' : 'hotel'; b.roof = rng.chance(0.5) ? 'hip' : 'flat';
    } else {
      b.floorH = 3.1; b.floors = rng.int(1, 3); b.style = 'stucco'; b.roof = 'hip';
    }
    b.h = b.floors * b.floorH; b.tint = rng.pick(HOUSE_COLORS); b.podium = 0;
  } else if (district === 'strand') {
    b.floorH = 3.2;
    const nearBridge = Math.exp(-Math.pow((cx - 700) / 420, 2));
    b.floors = Math.round(rng.range(5, 13) + nearBridge * rng.range(0, 14));
    b.h = b.floors * b.floorH + 5; b.podium = 5;
    b.style = rng.chance(0.8) ? 'hotel' : 'deco';
    b.tint = rng.pick(HOTEL_COLORS); b.roof = 'flat'; b.tiers = [];
    if (b.floors > 12 && rng.chance(0.6)) b.tiers.push({ inset: rng.range(3, 6), frac: rng.range(0.6, 0.8) });
  } else { // ironwharf
    b.floorH = rng.range(5.5, 7); b.floors = rng.int(1, 3); b.h = b.floors * b.floorH; b.podium = 0;
    b.style = rng.chance(0.55) ? 'brick' : 'metal';
    b.tint = b.style === 'metal' ? rng.pick(METAL_COLORS) : [1, 1, 1];
    b.roof = rng.chance(0.4) ? 'barrel' : 'flat';
  }
  b.tiers = b.tiers || [];
  return b;
}

function placeBuildings(grid, nodes, edges, rng) {
  const out = [];
  const order = edges.map((e, i) => i).sort((a, b) => {
    const pa = edges[a].type === 'avenue' ? 0 : 1, pb = edges[b].type === 'avenue' ? 0 : 1;
    return pa - pb;
  });
  for (const ei of order) {
    const e = edges[ei];
    if (e.bridge) continue;
    for (const s of [-1, 1]) {
      const hw = e.width / 2 + e.sidewalk;
      const along0 = e.axis === 'x' ? e.z0 : e.x0, along1 = e.axis === 'x' ? e.z1 : e.x1;
      // probe district on this side
      const probeOff = hw + 8;
      const pmx = e.axis === 'x' ? e.x0 + s * probeOff : (e.x0 + e.x1) / 2;
      const pmz = e.axis === 'x' ? (e.z0 + e.z1) / 2 : e.z0 + s * probeOff;
      const dist = districtAt(pmx, pmz);
      const P = DP[dist];
      if (!P) continue;
      let t = Math.ceil(along0);
      t += t % 2 ? 1 : 0;
      while (t < along1 - 6) {
        const w = snap(rng.range(P.w[0], P.w[1]));
        let d = snap(rng.range(P.d[0], P.d[1]));
        const sb = snap(rng.range(P.setback[0], P.setback[1]));
        const front = e.axis === 'x' ? e.x0 + s * (hw + sb) : e.z0 + s * (hw + sb);
        let placed = false;
        for (const dd of [d, snap(d * 0.7), snap(d * 0.5)]) {
          if (dd < 8) break;
          let wa = w;
          for (let tries = 0; tries < 3 && !placed; tries++) {
            const a0 = t, a1 = Math.min(t + wa, along1);
            if (a1 - a0 < 8) break;
            const f0 = s > 0 ? front : front - dd, f1 = s > 0 ? front + dd : front;
            const r = e.axis === 'x' ? [f0, a0, f1, a1] : [a0, f0, a1, f1];
            if (rectAll(grid, r[0], r[1], r[2], r[3], T.LOT)) {
              const bd = districtAt((r[0] + r[2]) / 2, (r[1] + r[3]) / 2);
              const spec = makeSpec(DP[bd] ? bd : dist, r[0], r[1], r[2], r[3], rng, e.type);
              spec.id = out.length;
              spec.facing = e.axis === 'x' ? (s > 0 ? 'west' : 'east') : (s > 0 ? 'north' : 'south');
              spec.edge = e.id;
              out.push(spec);
              fill(grid, r[0], r[1], r[2], r[3], T.BUILDING);
              t = a1 + snap(rng.range(P.gap[0], P.gap[1]));
              placed = true;
            } else wa = snap(wa * 0.66);
          }
          if (placed) break;
        }
        if (!placed) t += 2;
      }
    }
  }
  return out;
}

// Fill what is left inside blocks (courtyard buildings, back towers, sheds)
const INFILL = {
  meridian: { p: 1, sizes: [[34, 34], [28, 26], [22, 22], [18, 16]] },
  strand: { p: 0.8, sizes: [[30, 24], [22, 20], [16, 14]] },
  ironwharf: { p: 0.9, sizes: [[44, 32], [30, 24], [20, 16]] },
  lantern: { p: 0.45, sizes: [[14, 12], [10, 10]] },
};
function infill(grid, rng, out, edges) {
  const W = grid.W, H = grid.H, c = grid.cell;
  for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) {
    if (grid.data[j * W + i] !== T.LOT) continue;
    const x = grid.x0 + i * c, z = grid.z0 + j * c;
    const d = districtAt(x + 6, z + 6), P = INFILL[d];
    if (!P || rng.next() > P.p) continue;
    for (const [w0, d0] of P.sizes) {
      const [w, dd] = rng.chance(0.5) ? [w0, d0] : [d0, w0];
      // keep a 2 m service gap around infill buildings
      if (!rectAll(grid, x - 2, z - 2, x + w + 2, z + dd + 2, T.LOT)) continue;
      const spec = makeSpec(d, x, z, x + w, z + dd, rng, 'street');
      if (d === 'meridian') { spec.podium = 0; spec.h -= 5; spec.h = Math.max(spec.h, 14); }
      spec.id = out.length; spec.facing = 'inner'; spec.edge = -1;
      out.push(spec);
      fill(grid, x, z, x + w, z + dd, T.BUILDING);
      break;
    }
  }
  void edges;
}

// --------------------------------------------------------------- props ----
function placeProps(grid, nodes, edges, rng) {
  const trees = [];   // {x,z,y,kind,s}
  const lamps = [];   // {x,z,dir}
  const kindFor = (d) => d === 'strand' ? 'palm' : d === 'jacaranda' ? 'jacaranda' : d === 'lantern' ? 'cypress' : 'round';
  const isWalk = (x, z) => { const v = gridGet(grid, x, z); return v === T.SIDEWALK || v === T.PROMENADE; };
  for (const e of edges) {
    if (e.bridge) continue;
    const len = e.length;
    for (const s of [-1, 1]) {
      const offT = e.width / 2 + e.sidewalk - 1.1;
      const offL = e.width / 2 + 0.5;
      const dist = districtAt(e.axis === 'x' ? e.x0 + s * (e.width / 2 + 10) : (e.x0 + e.x1) / 2, e.axis === 'z' ? e.z0 + s * (e.width / 2 + 10) : (e.z0 + e.z1) / 2);
      const pos = (t, off) => e.axis === 'x' ? [e.x0 + s * off, e.z0 + t] : [e.x0 + t, e.z0 + s * off];
      const startA = e.trimA + e.cwA + 4, endB = len - e.trimB - e.cwB - 4;
      // lamps
      const lampStep = e.type === 'alley' ? 26 : 32;
      for (let t = startA + (s > 0 ? lampStep / 2 : 2); t < endB; t += lampStep) {
        const [x, z] = pos(t, offL);
        if (isWalk(x, z)) lamps.push({ x, z, nx: e.axis === 'x' ? -s : 0, nz: e.axis === 'z' ? -s : 0 });
      }
      if (e.type === 'alley' || dist === 'ironwharf') continue;
      const step = dist === 'strand' ? 16 : 13;
      for (let t = startA + 5; t < endB - 3; t += step) {
        const [x, z] = pos(t, offT);
        if (!isWalk(x, z)) continue;
        if (rng.chance(0.1)) continue;
        trees.push({ x, z, y: PLATE_TOP, kind: kindFor(dist), s: rng.range(0.85, 1.15) });
      }
    }
  }
  // promenade palms
  for (let x = -150; x < 1460; x += 17) {
    if (Math.abs(x - 700) < 16 || Math.abs(x - 200) < 14) continue;
    trees.push({ x: x + rng.range(-2, 2), z: 579.5, y: PLATE_TOP, kind: 'palm', s: rng.range(1.0, 1.35) });
  }
  // park, plazas, yards
  const W = grid.W, H = grid.H, c = grid.cell;
  for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) {
    const v = grid.data[j * W + i];
    const x = grid.x0 + (i + 0.5) * c, z = grid.z0 + (j + 0.5) * c;
    if (v === T.PARK) {
      if (rng.chance(0.075)) trees.push({ x: x + rng.range(-1, 1), z: z + rng.range(-1, 1), y: PLATE_TOP, kind: rng.chance(0.25) ? 'jacaranda' : 'round', s: rng.range(0.9, 1.5) });
    } else if (v === T.LOT) {
      const d = districtAt(x, z);
      // keep trees away from walls
      const clear = rectAll(grid, x - 3, z - 3, x + 3, z + 3, T.LOT);
      if (!clear) continue;
      if (d === 'jacaranda' && rng.chance(0.06)) trees.push({ x, z, y: PLATE_TOP, kind: rng.chance(0.55) ? 'jacaranda' : 'round', s: rng.range(0.8, 1.3) });
      else if (d === 'lantern' && rng.chance(0.02)) trees.push({ x, z, y: PLATE_TOP, kind: rng.chance(0.5) ? 'cypress' : 'round', s: rng.range(0.7, 1.0) });
      else if (d === 'meridian' && rng.chance(0.01)) trees.push({ x, z, y: PLATE_TOP, kind: 'round', s: rng.range(0.7, 1.0) });
      else if (d === 'strand' && rng.chance(0.03)) trees.push({ x, z, y: PLATE_TOP, kind: 'palm', s: rng.range(0.9, 1.3) });
    }
  }
  // old-town plaza: ring of cypress
  for (let k = 0; k < 14; k++) {
    const x = lerp(PLAZA_OLD.x0 + 10, PLAZA_OLD.x1 - 10, k / 13);
    for (const z of [PLAZA_OLD.z0 + 9, PLAZA_OLD.z1 - 9]) if (gridGet(grid, x, z) === T.PLAZA) trees.push({ x, z, y: PLATE_TOP, kind: 'cypress', s: 1.1 });
  }
  return { trees, lamps };
}

// Hillside villas on Cresthill (placed on the natural terrain)
function placeVillas(rng, startId) {
  const out = [], pools = [];
  const taken = [];
  for (let tries = 0; tries < 4000 && out.length < 230; tries++) {
    const x = rng.range(-1500, 1700), z = rng.range(-1300, -745);
    if (Math.abs(x - riverX(z)) < 90) continue;
    if (Math.hypot(x - OBSERVATORY.x, z - OBSERVATORY.z) < 70) continue;
    const w = snap(rng.range(12, 20)), d = snap(rng.range(10, 15));
    const hs = [terrainHeight(x, z), terrainHeight(x + w, z), terrainHeight(x, z + d), terrainHeight(x + w, z + d)];
    const lo = Math.min(...hs), hi = Math.max(...hs);
    if (hi - lo > 4.5 || lo < 3 || lo > 190) continue;
    if (fbm(x * 0.004, z * 0.004, 2) < 0.42) continue;   // clustered neighbourhoods
    if (taken.some(t => Math.abs(t.x - x) < 34 && Math.abs(t.z - z) < 30)) continue;
    taken.push({ x, z });
    const floors = rng.int(1, 2);
    const b = { id: startId + out.length, x0: x, z0: z, x1: x + w, z1: z + d, y: lo, district: 'cresthill', seed: Math.floor(rng.next() * 1e9),
      floorH: 3.3, floors, h: floors * 3.3 + (hi - lo) + 0.6, style: 'stucco', tint: rng.pick(HOUSE_COLORS),
      roof: rng.chance(0.55) ? 'flat' : 'hip', podium: 0, tiers: [] };
    out.push(b);
    // pool terrace on the downhill side (towards the sea = +z)
    const ph = terrainHeight(x + w / 2, z + d + 6);
    if (rng.chance(0.75)) pools.push({ x0: x + 1, z0: z + d + 1.5, x1: x + Math.min(w - 1, 11), z1: z + d + 6.5, y: Math.max(lo, ph) + 0.4, base: Math.min(lo, ph) - 1 });
  }
  return { villas: out, pools };
}

// ---------------------------------------------------------- public API ----
export function generateCity(seed = 1907) {
  const rng = new RNG(seed);
  const lines = buildLines(rng);
  const { nodes, edges } = buildGraph(lines, rng);
  // suspension bridge to Gull Island
  const start = nodes.find(n => n.x === 700 && n.z === 560);
  const island = { id: nodes.length, x: 700, z: 1040, edges: [] };
  nodes.push(island);
  const be = { id: edges.length, a: start.id, b: island.id, axis: 'x', type: 'avenue', name: 'Gull Span' };
  edges.push(be); start.edges.push(be.id); island.edges.push(be.id);
  finishGraph(nodes, edges);
  be.bridge = 'suspension';
  be.trimB = 0; be.cwB = 0;

  const grid = makeGrid();
  rasterize(grid, nodes, edges);
  const buildings = placeBuildings(grid, nodes, edges, rng);
  infill(grid, rng, buildings, edges);
  const props = placeProps(grid, nodes, edges, rng);
  const { villas, pools } = placeVillas(rng, buildings.length);
  buildings.push(...villas);

  return {
    name: 'Vesperra',
    seed, nodes, edges, grid, buildings, trees: props.trees, lamps: props.lamps, villaPools: pools,
    districts: DISTRICTS, T, CELL, PLATE_TOP, WATER_LEVEL,
    landmarks: {
      sunspire: SUNSPIRE, basilica: BASILICA, observatory: OBSERVATORY, park: PARK_RECT, island: ISLAND, wheel: WHEEL,
      wheelPier: WHEEL_PIER, oldPlaza: PLAZA_OLD, spirePlaza: SPIRE_PLAZA, pool: POOL_RECT, dockPiers: DOCK_PIERS,
    },
    // helpers
    districtAt, terrainHeight, shoreZ,
    cellAt: (x, z) => gridGet(grid, x, z),
    // height of the walkable surface at (x,z) (ignores bridges)
    groundHeight(x, z) {
      const v = gridGet(grid, x, z);
      if (v === T.ROAD) return 0;
      if (v === T.VOID || v === T.WATER) return Math.max(terrainHeight(x, z), v === T.WATER ? WATER_LEVEL : -100);
      if (v === T.POOL) return 0.05;
      if (v === T.PIER) return 0.6;
      return PLATE_TOP;
    },
    // deck height along the Gull Span (t in 0..1 from shore to island)
    bridgeDeck(t) { return lerp(0.0, 8, t) + 20 * Math.sin(Math.PI * t); },
  };
}
