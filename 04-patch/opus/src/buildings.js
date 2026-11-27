// Turns building specs from citydata into merged, chunked meshes.
import * as THREE from 'three';
import { ChunkedBuilder } from './geo.js';
import { RNG } from './rng.js';

const STYLE = {
  office: { cw: 3.6, rough: 0.78, metal: 0.05, emi: 1.25 },
  glass:  { cw: 3.0, rough: 0.22, metal: 0.55, emi: 1.0 },
  deco:   { cw: 3.3, rough: 0.8, metal: 0.0, emi: 1.25 },
  stucco: { cw: 3.4, rough: 0.92, metal: 0.0, emi: 1.15 },
  hotel:  { cw: 4.2, rough: 0.7, metal: 0.05, emi: 1.1 },
  brick:  { cw: 4.6, rough: 0.9, metal: 0.0, emi: 1.0 },
  metal:  { cw: 6.0, rough: 0.6, metal: 0.3, emi: 0.9 },
};

const NEON = [[2.2, 1.1, 0.45], [2.0, 0.5, 0.9], [0.4, 1.6, 2.0], [0.5, 1.9, 1.4], [2.2, 1.7, 0.6], [1.6, 0.7, 2.0]];
const TILE_TINTS = [[1, 0.95, 0.92], [1, 0.95, 0.92], [0.92, 0.78, 0.7], [1.05, 1.02, 0.9], [0.85, 0.66, 0.58], [0.62, 0.66, 0.74]];
const ROOF_COLS = [[0.72, 0.66, 0.58], [0.62, 0.6, 0.57], [0.78, 0.7, 0.6], [0.55, 0.5, 0.46], [0.8, 0.62, 0.5], [0.5, 0.58, 0.4], [0.7, 0.7, 0.68]];

export function buildBuildings(city, TX) {
  const mats = {};
  for (const [k, s] of Object.entries(STYLE)) {
    mats[k] = new THREE.MeshStandardMaterial({
      map: TX[k].map, emissiveMap: TX[k].emissive, emissive: 0xffffff, emissiveIntensity: s.emi,
      vertexColors: true, roughness: s.rough, metalness: s.metal,
    });
  }
  mats.shop = new THREE.MeshStandardMaterial({ map: TX.shop.map, emissiveMap: TX.shop.emissive, emissive: 0xffffff, emissiveIntensity: 1.4, vertexColors: true, roughness: 0.6 });
  mats.roofFlat = new THREE.MeshStandardMaterial({ map: TX.gravel, vertexColors: true, roughness: 0.95 });
  mats.roofTile = new THREE.MeshStandardMaterial({ map: TX.tiles, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  mats.trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  mats.gold = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.9 });
  mats.neon = new THREE.MeshBasicMaterial({ vertexColors: true });

  const B = {};
  let OY = 0;
  const getRaw = (k) => (B[k] || (B[k] = new ChunkedBuilder(1000)));
  const get = (k) => ({ at: (x, z) => { const g = getRaw(k).at(x, z); g.yOff = OY; return g; } });
  const tile = 8;

  for (const b of city.buildings) {
    const rng = new RNG(b.seed);
    OY = b.y || 0;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const st = STYLE[b.style];
    const fac = get(b.style).at(cx, cz);
    const uOff = rng.int(0, 7), vOff = rng.int(0, 7);
    const facUV = (yBase, floorH) => (a0, a1, y0, y1, len) => {
      const n = Math.max(1, Math.round(len / st.cw));
      const cw = len / n;
      const u0 = (uOff + a0 / cw) / tile, u1 = (uOff + a1 / cw) / tile;
      const v0 = (vOff + (y0 - yBase) / floorH) / tile, v1 = (vOff + (y1 - yBase) / floorH) / tile;
      return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    };
    let x0 = b.x0, z0 = b.z0, x1 = b.x1, z1 = b.z1;
    let y = -0.6;
    const trimCol = [b.tint[0] * 0.92, b.tint[1] * 0.9, b.tint[2] * 0.88];
    const roofCol = rng.pick(ROOF_COLS);
    if (b.podium) {
      const shop = get('shop').at(cx, cz);
      const p = 0.5;
      shop.walls(x0 - p, z0 - p, x1 + p, z1 + p, y, b.podium, [1, 1, 1], (a0, a1, yy0, yy1, len) => {
        const n = Math.max(1, Math.round(len / 4.8)); const cw = len / n;
        return [[(uOff + a0 / cw) / 8, (yy0) / b.podium], [(uOff + a1 / cw) / 8, yy0 / b.podium], [(uOff + a1 / cw) / 8, yy1 / b.podium], [(uOff + a0 / cw) / 8, yy1 / b.podium]];
      });
      get('trim').at(cx, cz).box(x0 - p - 0.15, b.podium, z0 - p - 0.15, x1 + p + 0.15, b.podium + 0.5, z1 + p + 0.15, [0.75, 0.72, 0.68]);
      y = b.podium + 0.5;
    }
    const base = b.podium ? b.podium + 0.5 : 0;
    // tiers
    const levels = [];
    let top = b.h;
    let cur = base;
    const tiers = b.tiers || [];
    for (const t of tiers) {
      let yb = cur + (top - cur) * t.frac;
      yb = base + Math.round((yb - base) / b.floorH) * b.floorH;
      if (yb - cur < b.floorH * 3 || top - yb < b.floorH * 3) continue;
      levels.push({ y0: cur, y1: yb }); cur = yb;
    }
    levels.push({ y0: cur, y1: top });
    let inset = 0;
    for (let li = 0; li < levels.length; li++) {
      const L = levels[li];
      if (li > 0) inset += tiers[li - 1] ? tiers[li - 1].inset : 3;
      const ax0 = x0 + inset, az0 = z0 + inset, ax1 = x1 - inset, az1 = z1 - inset;
      if (ax1 - ax0 < 6 || az1 - az0 < 6) break;
      fac.walls(ax0, az0, ax1, az1, li === 0 ? y : L.y0, L.y1, b.tint, facUV(base, b.floorH));
      const last = li === levels.length - 1;
      if (!last || b.roof === 'flat') {
        get('roofFlat').at(cx, cz).topRect(ax0, az0, ax1, az1, L.y1, roofCol, 6);
        // parapet
        const tr = get('trim').at(cx, cz), ph = 0.9, pt = 0.35;
        tr.box(ax0, L.y1, az0, ax1, L.y1 + ph, az0 + pt, trimCol);
        tr.box(ax0, L.y1, az1 - pt, ax1, L.y1 + ph, az1, trimCol);
        tr.box(ax0, L.y1, az0 + pt, ax0 + pt, L.y1 + ph, az1 - pt, trimCol);
        tr.box(ax1 - pt, L.y1, az0 + pt, ax1, L.y1 + ph, az1 - pt, trimCol);
      }
      if (last) {
        const w = ax1 - ax0, d = az1 - az0;
        if (b.roof === 'hip') hipRoof(get('roofTile').at(cx, cz), ax0, az0, ax1, az1, L.y1, Math.min(w, d) * rng.range(0.22, 0.32), rng.pick(TILE_TINTS).map(v => v * rng.range(0.92, 1.05)));
        else if (b.roof === 'barrel') barrelRoof(get('trim').at(cx, cz), ax0, az0, ax1, az1, L.y1, b.tint.map(v => v * 0.85));
        else {
          // rooftop clutter
          const tr = get('trim').at(cx, cz);
          const n = b.district === 'lantern' || b.district === 'jacaranda' ? rng.int(0, 1) : rng.int(1, 3);
          for (let k = 0; k < n; k++) {
            const bw = rng.range(2, Math.min(8, w * 0.35)), bd = rng.range(2, Math.min(8, d * 0.35)), bh = rng.range(1.2, 3.5);
            const px = rng.range(ax0 + 1.5, ax1 - 1.5 - bw), pz = rng.range(az0 + 1.5, az1 - 1.5 - bd);
            const g = rng.range(0.55, 0.75);
            tr.box(px, L.y1, pz, px + bw, L.y1 + bh, pz + bd, [g, g, g * 0.97]);
          }
          if (b.district === 'meridian' && w > 16 && d > 16 && rng.chance(0.5)) {
            // elevator / stair house
            const hw = Math.min(w, d) * 0.3;
            tr.box(cx - hw / 2 + 0.5, L.y1, cz - hw / 2, cx + hw / 2, L.y1 + 4.5, cz + hw / 2, trimCol);
          }
          if ((b.district === 'meridian' && b.h > 45 || b.district === 'strand' && b.h > 28) && rng.chance(0.4)) {
            // glowing light band on the parapet (evening accent)
            const nc = rng.pick(NEON), ng = get('neon').at(cx, cz), y0 = L.y1 + 0.9, y1 = y0 + 0.45, t = 0.2;
            ng.box(ax0 - t, y0, az0 - t, ax1 + t, y1, az0 + 0.15, nc);
            ng.box(ax0 - t, y0, az1 - 0.15, ax1 + t, y1, az1 + t, nc);
            ng.box(ax0 - t, y0, az0 + 0.15, ax0 + 0.15, y1, az1 - 0.15, nc);
            ng.box(ax1 - 0.15, y0, az0 + 0.15, ax1 + t, y1, az1 - 0.15, nc);
          }
          if (b.crown && li === levels.length - 1) crown(get('gold').at(cx, cz), get('trim').at(cx, cz), b.crown, ax0, az0, ax1, az1, L.y1, rng, trimCol);
        }
      }
    }
  }
  const meshes = [];
  for (const [k, cb] of Object.entries(B)) { for (const g of cb.map.values()) g.yOff = 0; meshes.push(...cb.meshes(mats[k])); }
  const group = new THREE.Group(); group.name = 'buildings';
  meshes.forEach(m => group.add(m));
  return { group, mats };
}

export function hipRoof(G, x0, z0, x1, z1, y, rh, col) {
  const o = 0.55; x0 -= o; z0 -= o; x1 += o; z1 += o;
  const w = x1 - x0, d = z1 - z0, s = 5.6;
  const yt = y + rh;
  if (w >= d) {
    const r = d / 2, xa = x0 + r, xb = x1 - r, zc = (z0 + z1) / 2, L = Math.hypot(r, rh) / s;
    G.quad([x0, y, z1], [x1, y, z1], [xb, yt, zc], [xa, yt, zc], [[x0 / s, 0], [x1 / s, 0], [xb / s, L], [xa / s, L]], col);
    G.quad([x1, y, z0], [x0, y, z0], [xa, yt, zc], [xb, yt, zc], [[x1 / s, 0], [x0 / s, 0], [xa / s, L], [xb / s, L]], col);
    G.tri([x1, y, z1], [x1, y, z0], [xb, yt, zc], [[z1 / s, 0], [z0 / s, 0], [zc / s, L]], col);
    G.tri([x0, y, z0], [x0, y, z1], [xa, yt, zc], [[z0 / s, 0], [z1 / s, 0], [zc / s, L]], col);
  } else {
    const r = w / 2, za = z0 + r, zb = z1 - r, xc = (x0 + x1) / 2, L = Math.hypot(r, rh) / s;
    G.quad([x1, y, z1], [x1, y, z0], [xc, yt, za], [xc, yt, zb], [[z1 / s, 0], [z0 / s, 0], [za / s, L], [zb / s, L]], col);
    G.quad([x0, y, z0], [x0, y, z1], [xc, yt, zb], [xc, yt, za], [[z0 / s, 0], [z1 / s, 0], [zb / s, L], [za / s, L]], col);
    G.tri([x0, y, z1], [x1, y, z1], [xc, yt, zb], [[x0 / s, 0], [x1 / s, 0], [xc / s, L]], col);
    G.tri([x1, y, z0], [x0, y, z0], [xc, yt, za], [[x1 / s, 0], [x0 / s, 0], [xc / s, L]], col);
  }
}

function barrelRoof(G, x0, z0, x1, z1, y, col) {
  const alongX = (x1 - x0) >= (z1 - z0);
  const r = (alongX ? z1 - z0 : x1 - x0) / 2, rise = r * 0.45, N = 10;
  const pts = [];
  for (let i = 0; i <= N; i++) { const a = Math.PI * i / N; pts.push([Math.cos(a) * r, Math.sin(a) * rise]); }
  const uv4 = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let i = 0; i < N; i++) {
    const [c0, h0] = pts[i], [c1, h1] = pts[i + 1];
    const shade = 0.85 + 0.15 * Math.sin(Math.PI * (i + 0.5) / N);
    const cc = col.map(v => v * shade);
    if (alongX) {
      const zc = (z0 + z1) / 2;
      G.quad([x1, y + h0, zc + c0], [x0, y + h0, zc + c0], [x0, y + h1, zc + c1], [x1, y + h1, zc + c1], uv4, cc);
    } else {
      const xc = (x0 + x1) / 2;
      G.quad([xc + c0, y + h0, z0], [xc + c0, y + h0, z1], [xc + c1, y + h1, z1], [xc + c1, y + h1, z0], uv4, cc);
    }
  }
  // end caps
  for (let i = 0; i < N; i++) {
    const [c0, h0] = pts[i], [c1, h1] = pts[i + 1];
    if (alongX) {
      const zc = (z0 + z1) / 2;
      G.tri([x1, y, zc], [x1, y + h0, zc + c0], [x1, y + h1, zc + c1], uv4, col);
      G.tri([x0, y, zc], [x0, y + h1, zc + c1], [x0, y + h0, zc + c0], uv4, col);
    } else {
      const xc = (x0 + x1) / 2;
      G.tri([xc, y, z0], [xc + c1, y + h1, z0], [xc + c0, y + h0, z0], uv4, col);
      G.tri([xc, y, z1], [xc + c0, y + h0, z1], [xc + c1, y + h1, z1], uv4, col);
    }
  }
}

function crown(gold, trim, kind, x0, z0, x1, z1, y, rng, col) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  const gc = [0.95, 0.72, 0.38];
  if (kind === 'pyramid') {
    const h = Math.min(w, d) * 0.7, p = [cx, y + h, cz];
    const a = [x0 + 1, y, z1 - 1], b = [x1 - 1, y, z1 - 1], c = [x1 - 1, y, z0 + 1], dd = [x0 + 1, y, z0 + 1];
    const uv = [[0, 0], [1, 0], [0.5, 1]];
    gold.tri(a, b, p, uv, gc); gold.tri(b, c, p, uv, gc); gold.tri(c, dd, p, uv, gc); gold.tri(dd, a, p, uv, gc);
  } else if (kind === 'spire') {
    const s = Math.min(w, d) * 0.22;
    trim.box(cx - s, y, cz - s, cx + s, y + 8, cz + s, col);
    gold.box(cx - 0.6, y + 8, cz - 0.6, cx + 0.6, y + 8 + rng.range(18, 30), cz + 0.6, gc);
  } else {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const fh = 6 + 10 * Math.sin(Math.PI * t);
      gold.box(x0 + 1 + (w - 2) * t - 0.4, y, z0 + 0.5, x0 + 1 + (w - 2) * t + 0.4, y + fh, z0 + 1.3, gc);
      gold.box(x0 + 1 + (w - 2) * t - 0.4, y, z1 - 1.3, x0 + 1 + (w - 2) * t + 0.4, y + fh, z1 - 0.5, gc);
    }
  }
}
