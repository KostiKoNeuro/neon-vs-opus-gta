// World queries (what is solid, how high is the ground, can a cop see you),
// road routing for the police, and the arcade car physics shared by the
// player, the police and every car that gets knocked out of traffic.
import { T, PLATE_TOP } from '../citydata.js';

const INF = 1e6;

export class World {
  constructor(city) {
    this.city = city;
    const be = city.edges.find(e => e.bridge === 'suspension');
    this.bridge = { x: be.x0, z0: Math.min(be.z0, be.z1), z1: Math.max(be.z0, be.z1), hw: be.width / 2 - 0.6 };
    // static round obstacles: tree trunks and lamp posts
    this.obs = new Map();
    const add = (x, z, r) => { const k = this.key(x, z); let a = this.obs.get(k); if (!a) this.obs.set(k, a = []); a.push(x, z, r); };
    for (const t of city.trees) { const c = city.cellAt(t.x, t.z); if (c === T.SIDEWALK || c === T.PLAZA || c === T.PROMENADE || c === T.PARK || c === T.LOT) add(t.x, t.z, t.kind === 'palm' ? 0.3 : 0.38 * (t.s || 1)); }
    for (const l of city.lamps) add(l.x, l.z, 0.16);
    this.buildGraph();
    this.ramps = [];
    this.smooth = false;
  }
  // wedge ramps: {x, z, h (heading the ramp faces), len, wid, ht}
  addRamp(r) { if (r.base === undefined) r.base = this.surface(r.x, r.z, 0); r.s = Math.sin(r.h); r.c = Math.cos(r.h); r.rad = Math.hypot(r.len, r.wid) / 2 + 1; this.ramps.push(r); return r; }
  rampAt(x, z) {
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z;
      if (Math.abs(dx) > r.rad || Math.abs(dz) > r.rad) continue;
      const lz = dx * r.s + dz * r.c, lx = dx * r.c - dz * r.s;
      if (Math.abs(lx) < r.wid / 2 && Math.abs(lz) < r.len / 2) return { r, ht: r.ht * (lz / r.len + 0.5) };
    }
    return null;
  }
  addObstacle(x, z, r) { const k = this.key(x, z); let a = this.obs.get(k); if (!a) this.obs.set(k, a = []); a.push(x, z, r); }
  key(x, z) { return Math.floor(x / 4) * 100003 + Math.floor(z / 4); }
  // walkable / drivable surface height near height y (bridge deck aware)
  surface(x, z, y) {
    this.smooth = false;
    if (this.ramps.length) {
      const q = this.rampAt(x, z);
      if (q) { const base = q.r.base; this.smooth = true; if (y === undefined || q.ht + base < y + 1.2 || q.ht < 0.8) return base + q.ht; return INF; }
    }
    const b = this.bridge;
    if (z > b.z0 - 2 && z < b.z1 + 2) {
      const dx = Math.abs(x - b.x);
      if (dx < b.hw + 4) {
        const t = Math.min(1, Math.max(0, (z - b.z0) / (b.z1 - b.z0)));
        const deck = this.city.bridgeDeck(t);
        if (dx < b.hw) { if (y === undefined || Math.abs(deck - y) < 3 || deck < 1.2) { this.smooth = true; return deck; } }
        else if (deck > 1.0) return INF;   // railings
      }
    }
    const v = this.city.cellAt(x, z);
    if (v === T.ROAD) return 0;
    if (v === T.BUILDING || v === T.WATER || v === T.POOL) return INF;
    if (v === T.VOID) {
      const h = this.city.terrainHeight(x, z);
      if (h < -0.95 || h > 30) return INF;
      this.smooth = true;
      return h;
    }
    if (v === T.PIER) return 0.6;
    return PLATE_TOP;
  }
  circleHit(x, z, pad) {
    const k0 = Math.floor(x / 4), j0 = Math.floor(z / 4);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = this.obs.get((k0 + i) * 100003 + (j0 + j)); if (!a) continue;
      for (let q = 0; q < a.length; q += 3) { const dx = x - a[q], dz = z - a[q + 1], r = a[q + 2] + pad; if (dx * dx + dz * dz < r * r) return true; }
    }
    return false;
  }
  blocked(x, z, y, step, pad = 0) {
    const s = this.surface(x, z, y);
    if (s > y + step) return true;
    return this.circleHit(x, z, pad);
  }
  // line of sight at street level (buildings block)
  los(x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 3);
    for (let i = 1; i < n; i++) { const t = i / n; if (this.city.cellAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) === T.BUILDING) return false; }
    return true;
  }

  // ---------------------------------------------------------------- routing --
  buildGraph() {
    const { nodes, edges } = this.city;
    this.adj = nodes.map(() => []);
    for (const e of edges) { if (e.type === 'alley') continue; this.adj[e.a].push([e.b, e.length]); this.adj[e.b].push([e.a, e.length]); }
    this.dist = new Float32Array(nodes.length); this.next = new Int32Array(nodes.length);
  }
  nearestNode(x, z, filter) {
    let best = -1, bd = Infinity;
    const N = this.city.nodes;
    for (let i = 0; i < N.length; i++) { const n = N[i]; if (!this.adj[i].length) continue; if (filter && !filter(n)) continue; const d = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  // shortest-path tree towards node `goal`: next[i] = the node to drive to from i
  routeTo(goal) {
    const n = this.city.nodes.length, D = this.dist, NX = this.next;
    D.fill(1e9); NX.fill(-1); D[goal] = 0; NX[goal] = goal;
    const heap = [[0, goal]];
    while (heap.length) {
      // tiny binary heap
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } }
      const [d, u] = top; if (d > D[u]) continue;
      for (const [w, len] of this.adj[u]) {
        const nd = d + len;
        if (nd < D[w]) { D[w] = nd; NX[w] = u; heap.push([nd, w]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } }
      }
    }
    void n;
  }
  // nearest point on the road network + the edge it lies on
  nearestEdge(x, z) {
    let best = null, bd = Infinity;
    for (const e of this.city.edges) {
      if (e.type === 'alley') continue;
      const px = Math.min(Math.max(x, Math.min(e.x0, e.x1)), Math.max(e.x0, e.x1)), pz = Math.min(Math.max(z, Math.min(e.z0, e.z1)), Math.max(e.z0, e.z1));
      const d = (px - x) * (px - x) + (pz - z) * (pz - z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
}

// ------------------------------------------------------------- car physics --
export const SPECS = {
  sedan:   { top: 43, acc: 10.5, mass: 1.4, grip: 7.5, steer: 0.58, hp: 160, name: 'Sedan' },
  compact: { top: 38, acc: 10, mass: 1.1, grip: 7.5, steer: 0.62, hp: 130, name: 'Hatchback' },
  sport:   { top: 55, acc: 16, mass: 1.3, grip: 8.5, steer: 0.58, hp: 140, name: 'Sport coupe' },
  taxi:    { top: 43, acc: 10.5, mass: 1.4, grip: 7.5, steer: 0.58, hp: 170, name: 'Taxi' },
  police:  { top: 49, acc: 13, mass: 1.6, grip: 8, steer: 0.58, hp: 190, name: 'Police cruiser' },
  van:     { top: 34, acc: 7.5, mass: 2.4, grip: 6.5, steer: 0.5, hp: 220, name: 'Delivery van' },
  suv:     { top: 42, acc: 11, mass: 1.8, grip: 7.5, steer: 0.56, hp: 200, name: 'SUV' },
  luxury:  { top: 50, acc: 14, mass: 1.9, grip: 8, steer: 0.56, hp: 230, name: 'Luxury SUV' },
  race:    { top: 68, acc: 21, mass: 1.1, grip: 9.5, steer: 0.6, hp: 150, name: 'Track racer' },
  bus:     { top: 25, acc: 4.2, mass: 7, grip: 6, steer: 0.42, hp: 400, name: 'City bus' },
  truck:   { top: 29, acc: 5.2, mass: 5.5, grip: 6, steer: 0.44, hp: 340, name: 'Box truck' },
};

export function initPhys(v) {
  const sp = SPECS[v.type] || SPECS.sedan;
  v.spec = sp;
  const s = v.speed || 0;
  v.vx = Math.sin(v.heading) * s; v.vz = Math.cos(v.heading) * s;
  v.av = 0; v.vy = 0; v.roll = 0; v.pitch = 0;
  if (v.hp === undefined || v.hp === null) v.hp = sp.hp;
  v.skid = 0; v.lastVF = s; v.air = false; v.gPrev = undefined; v.gripK = 1; v.drift = 0;
}

const PTS = [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1], [0, -1], [1, 0], [-1, 0]];
function carBlocked(world, x, z, y, h, hl, hw) {
  const s = Math.sin(h), c = Math.cos(h);
  for (const [a, b] of PTS) {
    const lx = a * hw, lz = b * hl;
    const px = x + c * lx + s * lz, pz = z - s * lx + c * lz;
    if (world.blocked(px, pz, y, 0.95, 0.05)) return true;
  }
  return false;
}

// input: {thr: -1..1, steer: -1..1 (+ = left), hand: bool}
// returns impact speed of the hardest wall hit this step (0 if none)
export function stepCar(v, inp, dt, world) {
  const sp = v.spec;
  const h = v.heading, fx = Math.sin(h), fz = Math.cos(h), rx = -fz, rz = fx;
  let vF = v.vx * fx + v.vz * fz, vR = v.vx * rx + v.vz * rz;
  const air = !!v.air;
  const thr = v.hp > 0 && !air ? inp.thr : 0;
  const aF = Math.abs(vF);
  const boost = inp.boost && thr > 0 ? 1 : 0;
  const top = sp.top * (boost ? 1.3 : 1) * (inp.topK || 1);
  // arcade: punchy launch, strong brakes, easy reverse
  if (thr > 0) {
    if (vF < -0.5) vF += 30 * dt;
    else vF += (sp.acc * 1.3 + boost * 14) * thr * Math.max(0.04, 1 - Math.pow(Math.max(0, vF) / top, 3)) * dt;
  } else if (thr < 0) {
    if (vF > 0.5) vF -= 30 * dt;
    else if (vF > -sp.top * 0.35) vF -= sp.acc * 0.8 * dt;
  } else if (!air) {
    const d = (1.0 + 0.008 * aF * aF) * dt; vF = aF <= d ? 0 : vF - Math.sign(vF) * d;
  }
  if (vF > top * 1.02) vF -= (vF - top) * Math.min(1, dt * 1.5);
  if (inp.hand && !air) { const d = 4.5 * dt; vF = Math.abs(vF) <= d ? 0 : vF - Math.sign(vF) * d; }
  if (v.hp <= 0) { const d = 5 * dt; vF = Math.abs(vF) <= d ? 0 : vF - Math.sign(vF) * d; }
  // tyres: lateral grip. The handbrake lets the back step out; grip comes back
  // gradually afterwards so a drift can be held and caught with counter-steer.
  v.gripK = v.gripK === undefined ? 1 : v.gripK;
  if (inp.hand && aF > 5) v.gripK = Math.max(0.24, v.gripK - dt * 2.6);
  else v.gripK = Math.min(1, v.gripK + dt * (thr > 0 ? 0.9 : 1.6));
  const slideFac = Math.abs(vR) > 7 ? 0.6 : 1;
  const grip = air ? 0 : sp.grip * v.gripK * slideFac;
  const vR0 = vR;
  vR *= Math.exp(-grip * dt);
  // a drift on the throttle turns sideways speed into forward speed
  if (!air && thr > 0 && v.gripK < 0.95) vF += Math.abs(vR0 - vR) * 0.55 * Math.sign(vF || 1);
  // steering: bicycle model with speed-sensitive lock, sharper in drifts
  const lock = inp.steer * sp.steer / (1 + aF / 34);
  const wb = v.len * 0.6;
  let target = vF * Math.tan(lock) / wb;
  if (v.gripK < 0.9 && aF > 6) target *= 1.35 + (1 - v.gripK) * 0.45;
  // drift assist: off the handbrake the car gently swings back towards where it is going
  if (!inp.hand && !air && aF > 5) { const slip = Math.atan2(-vR, Math.abs(vF)) * Math.sign(vF || 1); if (Math.abs(slip) > 0.35) target += slip * 2.2; }
  if (air) target = v.av;
  const rate = air ? 0.5 : Math.abs(vR) > 3 || inp.hand ? 6 : 14;
  v.av += (target - v.av) * Math.min(1, dt * rate);
  if (aF < 0.3 && Math.abs(vR) < 0.3) v.av *= 0.8;
  v.skid = air ? 0 : Math.max(Math.abs(vR) > 3 ? Math.min(1, (Math.abs(vR) - 3) / 5) : 0, inp.hand && aF > 8 ? 0.8 : 0, thr > 0.5 && aF < 7 && sp.acc > 12 ? 0.5 : 0);
  v.drift = Math.abs(vR) > 4 && aF > 8 ? Math.min(1, (Math.abs(vR) - 4) / 6) : 0;
  // visual body roll/pitch for weight
  const accF = (vF - v.lastVF) / Math.max(dt, 1e-3); v.lastVF = vF;
  v.roll += (Math.max(-0.1, Math.min(0.1, -v.av * vF * 0.004 - vR * 0.005)) - v.roll) * Math.min(1, dt * 6);
  const pitchT = air ? Math.max(-0.35, Math.min(0.35, -v.vy * 0.025)) : Math.max(-0.06, Math.min(0.06, -accF * 0.0035));
  v.pitch += (pitchT - v.pitch) * Math.min(1, dt * (air ? 3 : 5));
  v.vx = fx * vF + rx * vR; v.vz = fz * vF + rz * vR;

  // ---- move with axis-separated collision against the city
  const hl = v.len / 2 - 0.05, hw = v.wid / 2 - 0.05;
  let impact = 0;
  const stuckNow = carBlocked(world, v.x, v.z, v.y, v.heading, hl, hw);
  const nh = v.heading + v.av * dt;
  if (!stuckNow && carBlocked(world, v.x, v.z, v.y, nh, hl, hw)) { v.av *= -0.3; } else v.heading = nh;
  const nx = v.x + v.vx * dt;
  if (!stuckNow && carBlocked(world, nx, v.z, v.y, v.heading, hl, hw)) { impact = Math.max(impact, Math.abs(v.vx)); v.vx *= -0.25; v.vz *= 0.88; v.av += (Math.random() - 0.5) * 0.3; }
  else v.x = nx;
  const nz = v.z + v.vz * dt;
  if (!stuckNow && carBlocked(world, v.x, nz, v.y, v.heading, hl, hw)) { impact = Math.max(impact, Math.abs(v.vz)); v.vz *= -0.25; v.vx *= 0.88; v.av += (Math.random() - 0.5) * 0.3; }
  else v.z = nz;
  if (stuckNow) {
    // squeezed into something: nudge towards the nearest open road
    const e = world.nearestEdge(v.x, v.z);
    if (e) { const px = e.axis === 'x' ? e.x0 : v.x, pz = e.axis === 'x' ? v.z : e.z0; const d = Math.hypot(px - v.x, pz - v.z) || 1; v.x += (px - v.x) / d * Math.min(d, 8 * dt); v.z += (pz - v.z) / d * Math.min(d, 8 * dt); }
  }
  // ---- height: follow the ground; ramps, hills and the bridge launch the car
  const g = world.surface(v.x, v.z, v.y);
  const smooth = world.smooth;
  v.landed = 0;
  if (g < 1e5) {
    const gv = smooth && v.gSmooth && v.gPrev !== undefined ? (g - v.gPrev) / dt : 0;
    if (!air) {
      if (g >= v.y - 0.25) { if (smooth && g - v.y < 0.6) v.y = g; else v.y += (g - v.y) * Math.min(1, dt * 25); v.vy = Math.max(-2, Math.min(16, gv)); }
      else if (gv < -3 || g < v.y - 0.25) { v.air = true; }
      else v.y = g;
    }
    if (v.air) {
      v.vy -= (inp.lowG ? 9 : 21) * dt; v.y += v.vy * dt;
      if (v.y <= g) { v.landed = -v.vy; v.y = g; v.vy = 0; v.air = false; }
      v.airT = (v.airT || 0) + dt;
    } else v.airT = 0;
    v.gPrev = g; v.gSmooth = smooth;
  }
  if (v.y < -5) { v.y = 0; v.air = false; v.vy = 0; }
  v.speed = Math.hypot(v.vx, v.vz);
  return impact;
}

// oriented-box overlap between two vehicles; resolves and returns impulse
export function collideCars(a, b, aDyn, bDyn) {
  const ah = a.heading, bh = b.heading;
  const A = [Math.sin(ah), Math.cos(ah), -Math.cos(ah), Math.sin(ah)], B = [Math.sin(bh), Math.cos(bh), -Math.cos(bh), Math.sin(bh)];
  const dx = b.x - a.x, dz = b.z - a.z;
  const ahl = a.len / 2, ahw = a.wid / 2, bhl = b.len / 2, bhw = b.wid / 2;
  let best = Infinity, nx = 0, nz = 0;
  const axes = [[A[0], A[1]], [A[2], A[3]], [B[0], B[1]], [B[2], B[3]]];
  for (const [ux, uz] of axes) {
    const ra = ahl * Math.abs(A[0] * ux + A[1] * uz) + ahw * Math.abs(A[2] * ux + A[3] * uz);
    const rb = bhl * Math.abs(B[0] * ux + B[1] * uz) + bhw * Math.abs(B[2] * ux + B[3] * uz);
    const d = dx * ux + dz * uz;
    const o = ra + rb - Math.abs(d);
    if (o <= 0) return 0;
    if (o < best) { best = o; const s = d < 0 ? -1 : 1; nx = ux * s; nz = uz * s; }
  }
  const ma = aDyn ? a.spec.mass : 1e3, mb = bDyn ? b.spec.mass : 1e3;
  const ia = aDyn ? 1 / ma : 0, ib = bDyn ? 1 / mb : 0;
  if (ia + ib === 0) return 0;
  const push = Math.min(best, 0.6);
  a.x -= nx * push * ia / (ia + ib); a.z -= nz * push * ia / (ia + ib);
  b.x += nx * push * ib / (ia + ib); b.z += nz * push * ib / (ia + ib);
  const avx = a.vx || 0, avz = a.vz || 0, bvx = b.vx || 0, bvz = b.vz || 0;
  const vrel = (bvx - avx) * nx + (bvz - avz) * nz;
  if (vrel >= 0) return 0.01;
  const j = -(1.35) * vrel / (ia + ib);
  if (aDyn) { a.vx -= nx * j * ia; a.vz -= nz * j * ia; a.av += (Math.random() - 0.5) * j * ia * 0.25; }
  if (bDyn) { b.vx += nx * j * ib; b.vz += nz * j * ib; b.av += (Math.random() - 0.5) * j * ib * 0.25; }
  return -vrel;
}
