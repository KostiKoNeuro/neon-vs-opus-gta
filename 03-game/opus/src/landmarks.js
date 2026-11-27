// Hand-built landmarks: the Sunspire, Basilica of the Tides, Gull Span bridge,
// the lighthouse, the Sun Wheel, the Cresthill Observatory, cranes and a ship.
import * as THREE from 'three';
import { GeoBuilder } from './geo.js';
import { hipRoof } from './buildings.js';
import { RNG } from './rng.js';
import { PLATE_TOP } from './citydata.js';

function facadeWalls(G, x0, z0, x1, z1, y0, y1, cw, floorH, tint, uo = 0) {
  G.walls(x0, z0, x1, z1, y0, y1, tint, (a0, a1, b0, b1, len) => {
    const n = Math.max(1, Math.round(len / cw)), c = len / n;
    return [[(uo + a0 / c) / 8, b0 / floorH / 8], [(uo + a1 / c) / 8, b0 / floorH / 8], [(uo + a1 / c) / 8, b1 / floorH / 8], [(uo + a0 / c) / 8, b1 / floorH / 8]];
  });
}
const mesh = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; };

export function buildLandmarks(city, TX, bmats, rmats) {
  const group = new THREE.Group(); group.name = 'landmarks';
  const anim = [];
  const L = city.landmarks;
  const gold = new THREE.MeshStandardMaterial({ color: 0xf0b860, roughness: 0.25, metalness: 0.95 });
  const white = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const glowMat = (c, o = 0.9, s = 30) => new THREE.SpriteMaterial({ map: TX.glow, color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
  const addGlow = (x, y, z, c, s, o) => { const sp = new THREE.Sprite(glowMat(c, o)); sp.position.set(x, y, z); sp.scale.set(s, s, s); group.add(sp); return sp; };

  const fountainWater = new THREE.MeshStandardMaterial({ color: 0x2d6f80, roughness: 0.05, metalness: 0.3 });
  function fountain(x, fz, ring, y0) {
    const fnt = new GeoBuilder();
    for (let a = 0; a < 20; a++) {
      const a0 = a / 20 * Math.PI * 2, a1 = (a + 1) / 20 * Math.PI * 2;
      const p = (r, an, yy) => [x + Math.cos(an) * r, y0 + yy, fz + Math.sin(an) * r];
      fnt.quad(p(ring, a1, -0.2), p(ring, a0, -0.2), p(ring, a0, 0.8), p(ring, a1, 0.8), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.9, 0.85, 0.76]);
      fnt.quad(p(ring, a1, 0.8), p(ring, a0, 0.8), p(ring - 0.7, a0, 0.8), p(ring - 0.7, a1, 0.8), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.95, 0.9, 0.8]);
    }
    fnt.box(x - 1.6, y0, fz - 1.6, x + 1.6, y0 + 1.6, fz + 1.6, [0.9, 0.85, 0.76]);
    fnt.box(x - 0.6, y0 + 1.6, fz - 0.6, x + 0.6, y0 + 4.2, fz + 0.6, [0.92, 0.87, 0.78]);
    group.add(mesh(fnt.build(), white));
    const fw = new THREE.Mesh(new THREE.CircleGeometry(ring - 0.6, 24).rotateX(-Math.PI / 2), fountainWater);
    fw.position.set(x, y0 + 0.55, fz); fw.receiveShadow = true; group.add(fw);
    const spray = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.35, depthWrite: false }));
    spray.position.set(x, y0 + 5.2, fz); spray.rotation.x = Math.PI; group.add(spray);
  }

  // ------------------------------------------------------------ Sunspire --
  {
    const { x, z } = L.sunspire;
    const fac = new GeoBuilder(), trim = new GeoBuilder(), gb = new GeoBuilder();
    const tiers = [[24, -0.6, 72], [20, 72, 150], [16, 150, 212], [12, 212, 248]];
    const stone = [1.0, 0.95, 0.86];
    tiers.forEach(([h, y0, y1], i) => {
      facadeWalls(fac, x - h, z - h, x + h, z + h, y0, y1, 3.3, 3.6, stone, i * 3);
      trim.topRect(x - h, z - h, x + h, z + h, y1, [0.7, 0.66, 0.6], 6);
      // gold corner fins
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) gb.box(x + sx * h - 0.9, y0 + 2, z + sz * h - 0.9, x + sx * h + 0.9, y1 + 4, z + sz * h + 0.9, [1, 1, 1]);
      trim.box(x - h - 0.4, y1, z - h - 0.4, x + h + 0.4, y1 + 1.2, z + h + 0.4, [0.92, 0.86, 0.76]);
    });
    // stepped gold crown
    let y = 249.2;
    for (let k = 0; k < 5; k++) { const h = 11 - k * 2; gb.box(x - h, y, z - h, x + h, y + 4, z + h, [1, 1, 1]); y += 4; }
    gb.box(x - 0.8, y, z - 0.8, x + 0.8, y + 48, z + 0.8, [1, 1, 1]);
    // entrance canopy
    trim.box(x - 10, 6, z + 24, x + 10, 7, z + 30, [0.9, 0.84, 0.72]);
    group.add(mesh(fac.build(), bmats.deco), mesh(trim.build(), white), mesh(gb.build(), gold));
    const beacon = addGlow(x, y + 49, z, 0xff4030, 26, 1);
    anim.push((t) => { beacon.material.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2)); });
    addGlow(x, 255, z, 0xffc070, 70, 0.35);
    fountain(x, z + 40, 9, PLATE_TOP);
  }

  // ------------------------------------------------- Basilica of the Tides --
  {
    const { x, z } = L.basilica;
    const fac = new GeoBuilder(), roof = new GeoBuilder();
    const cream = [0.98, 0.92, 0.8];
    facadeWalls(fac, x - 48, z - 15, x + 40, z + 15, -0.6, 24, 6, 8, cream);       // nave
    facadeWalls(fac, x - 15, z - 38, x + 15, z + 38, -0.6, 24, 6, 8, cream);       // transept
    hipRoof(roof, x - 48, z - 15, x + 40, z + 15, 24, 9, [1, 0.95, 0.9]);
    hipRoof(roof, x - 15, z - 38, x + 15, z + 38, 24, 9, [1, 0.95, 0.9]);
    for (const sz of [-1, 1]) {  // bell towers at the west front
      const tz = z + sz * 20;
      facadeWalls(fac, x - 60, tz - 6, x - 48, tz + 6, -0.6, 46, 4, 6, cream);
      hipRoof(roof, x - 60, tz - 6, x - 48, tz + 6, 46, 9, [1, 0.95, 0.9]);
    }
    group.add(mesh(fac.build(), bmats.stucco), mesh(roof.build(), bmats.roofTile));
    // drum + dome + lantern
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 10, 24), new THREE.MeshStandardMaterial({ color: 0xf3e6cc, roughness: 0.85 }));
    drum.position.set(x, 34, z); drum.castShadow = drum.receiveShadow = true; group.add(drum);
    const pts = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * 15, Math.sin(a) * 19)); }
    const dome = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshStandardMaterial({ color: 0x5fa79a, roughness: 0.45, metalness: 0.5, flatShading: false }));
    dome.position.set(x, 39, z); dome.castShadow = true; group.add(dome);
    const ribs = new GeoBuilder();
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      for (let i = 0; i < 16; i++) {
        const t0 = i / 16 * Math.PI / 2, t1 = (i + 1) / 16 * Math.PI / 2;
        const p = (t, o) => [x + Math.cos(a + o) * Math.cos(t) * 15.15, 39 + Math.sin(t) * 19.1, z + Math.sin(a + o) * Math.cos(t) * 15.15];
        ribs.quad(p(t0, -0.012), p(t0, 0.012), p(t1, 0.012), p(t1, -0.012), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.95, 0.88, 0.7]);
      }
    }
    group.add(mesh(ribs.build(), white, false));
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3, 6, 8), new THREE.MeshStandardMaterial({ color: 0xf3e6cc, emissive: 0xffb060, emissiveIntensity: 0.25 }));
    lan.position.set(x, 61, z); group.add(lan);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3, 6, 8), gold); cap.position.set(x, 67, z); group.add(cap);
    addGlow(x, 61, z, 0xffb060, 16, 0.6);
    fountain(x + 68, z, 7, PLATE_TOP);
  }

  // ------------------------------------------------------------ Gull Span --
  {
    const e = city.edges.find(q => q.bridge === 'suspension');
    const X = e.x0, z0 = e.z0 + e.trimA, z1 = e.z1, L0 = e.z1 - e.z0;
    const hw = 11, steel = new GeoBuilder();
    const red = [0.78, 0.22, 0.14];
    const yAt = (zz) => city.bridgeDeck((zz - e.z0) / L0);
    const N = 60;
    // sloped slab between xa..xb along z: top at yAt()+dy, given thickness
    const slab = (G, xa, xb, dy, th, col, colSide) => {
      for (let i = 0; i < N; i++) {
        const za = z0 + (z1 - z0) * i / N, zb = z0 + (z1 - z0) * (i + 1) / N;
        const ta = yAt(za) + dy, tb = yAt(zb) + dy, ba = ta - th, bb = tb - th;
        const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
        G.quad([xa, tb, zb], [xb, tb, zb], [xb, ta, za], [xa, ta, za], uv, col);
        G.quad([xa, ba, za], [xb, ba, za], [xb, bb, zb], [xa, bb, zb], uv, colSide);
        G.quad([xb, ba, za], [xb, ta, za], [xb, tb, zb], [xb, bb, zb], uv, colSide);
        G.quad([xa, bb, zb], [xa, tb, zb], [xa, ta, za], [xa, ba, za], uv, colSide);
      }
    };
    slab(steel, X - 10, X + 10, -0.02, 3, [0.5, 0.16, 0.1], red);
    slab(steel, X - hw, X - 10, 0.2, 3.2, [0.8, 0.77, 0.72], red);
    slab(steel, X + 10, X + hw, 0.2, 3.2, [0.8, 0.77, 0.72], red);
    slab(steel, X - hw, X - hw + 0.25, 1.3, 1.1, [0.9, 0.9, 0.88], [0.9, 0.9, 0.88]);
    slab(steel, X + hw - 0.25, X + hw, 1.3, 1.1, [0.9, 0.9, 0.88], [0.9, 0.9, 0.88]);
    // the generic quad above with mapped points is fiddly; rebuild the top cleanly
    const top = new GeoBuilder();
    for (let i = 0; i < N; i++) {
      const za = z0 + (z1 - z0) * i / N, zb = z0 + (z1 - z0) * (i + 1) / N, ya = yAt(za), yb = yAt(zb);
      top.quad([X - 10, yb, zb], [X + 10, yb, zb], [X + 10, ya, za], [X - 10, ya, za], [[0, zb / 16], [1, zb / 16], [1, za / 16], [0, za / 16]], [1, 1, 1]);
    }
    group.add(mesh(top.build(), rmats.avenue, false));
    // towers
    const towerZ = [690, 930], TH = 98;
    for (const tz of towerZ) {
      const yd = yAt(tz);
      for (const s of [-1, 1]) {
        steel.box(X + s * 13 - 2, -8, tz - 2.5, X + s * 13 + 2, TH, tz + 2.5, red);
      }
      for (const yy of [yd - 6, 58, TH - 4]) steel.box(X - 13, yy, tz - 2, X + 13, yy + 4, tz + 2, red);
      steel.box(X - 16, -8, tz - 5, X + 16, -1.2, tz + 5, [0.7, 0.68, 0.64]);
    }
    // cables + suspenders
    const cablePts = (s) => {
      const pts = [];
      const anchorA = [X + s * 12, yAt(z0 + 8) + 1, z0 + 8], anchorB = [X + s * 12, yAt(z1 - 6) + 1, z1 - 6];
      const sag = (zz) => {
        if (zz <= towerZ[0]) { const t = (zz - anchorA[2]) / (towerZ[0] - anchorA[2]); return anchorA[1] + (TH - anchorA[1]) * Math.pow(t, 1.35); }
        if (zz >= towerZ[1]) { const t = (anchorB[2] - zz) / (anchorB[2] - towerZ[1]); return anchorB[1] + (TH - anchorB[1]) * Math.pow(t, 1.35); }
        const m = (towerZ[0] + towerZ[1]) / 2, hlf = (towerZ[1] - towerZ[0]) / 2, u = (zz - m) / hlf;
        return yAt(m) + 3 + (TH - yAt(m) - 3) * u * u;
      };
      for (let zz = anchorA[2]; zz <= anchorB[2]; zz += 5) pts.push(new THREE.Vector3(X + s * 12, sag(zz), zz));
      return { pts, sag };
    };
    const cableMat = new THREE.MeshStandardMaterial({ color: 0xc23a22, roughness: 0.5, metalness: 0.3 });
    for (const s of [-1, 1]) {
      const { pts, sag } = cablePts(s);
      const curve = new THREE.CatmullRomCurve3(pts);
      group.add(mesh(new THREE.TubeGeometry(curve, 160, 0.6, 6, false), cableMat));
      for (let zz = z0 + 14; zz < z1 - 8; zz += 9) {
        if (Math.abs(zz - towerZ[0]) < 4 || Math.abs(zz - towerZ[1]) < 4) continue;
        const yc = sag(zz), yd = yAt(zz) + 1.2;
        if (yc - yd > 1) steel.box(X + s * 12 - 0.12, yd, zz - 0.12, X + s * 12 + 0.12, yc, zz + 0.12, red);
      }
    }
    group.add(mesh(steel.build(), white));
    // red aviation lights + deck lamps glow
    for (const tz of towerZ) for (const s of [-1, 1]) addGlow(X + s * 13, TH + 2, tz, 0xff3020, 10, 0.9);
    const lampPos = [];
    for (let zz = z0 + 10; zz < z1; zz += 22) for (const s of [-1, 1]) lampPos.push(X + s * 10.6, yAt(zz) + 6, zz);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3));
    group.add(new THREE.Points(lg, new THREE.PointsMaterial({ map: TX.glow, size: 9, color: 0xffd090, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })));
  }

  // ----------------------------------------------------------- Lighthouse --
  {
    const lx = 722, lz = 1196, ly = city.terrainHeight(lx, lz) - 0.5;
    const segs = 6, H = 30;
    for (let i = 0; i < segs; i++) {
      const r0 = 4.2 - i * 0.22, r1 = 4.2 - (i + 1) * 0.22;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, H / segs, 20), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xc8362a : 0xf4efe6, roughness: 0.6 }));
      m.position.set(lx, ly + H / segs * (i + 0.5), lz); m.castShadow = true; group.add(m);
    }
    const gal = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.6, 20), new THREE.MeshStandardMaterial({ color: 0x333333 })); gal.position.set(lx, ly + H + 0.3, lz); group.add(gal);
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 3.6, 12), new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd27a, emissiveIntensity: 2.5 })); lan.position.set(lx, ly + H + 2.4, lz); group.add(lan);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3, 3, 12), new THREE.MeshStandardMaterial({ color: 0xb02a20, roughness: 0.5 })); cap.position.set(lx, ly + H + 5.7, lz); group.add(cap);
    // keeper's cottage
    const cot = new GeoBuilder();
    facadeWalls(cot, lx - 22, lz - 18, lx - 8, lz - 8, ly - 1, ly + 4, 3.4, 3.4, [1, 1, 1]);
    const roof = new GeoBuilder(); hipRoof(roof, lx - 22, lz - 18, lx - 8, lz - 8, ly + 4, 3, [1, 1, 1]);
    group.add(mesh(cot.build(), bmats.stucco), mesh(roof.build(), bmats.roofTile));
    // rotating beams
    const beamGeo = new THREE.ConeGeometry(9, 140, 16, 1, true); beamGeo.translate(0, -70, 0); beamGeo.rotateZ(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true });
    const pivot = new THREE.Group(); pivot.position.set(lx, ly + H + 2.4, lz);
    const b1 = new THREE.Mesh(beamGeo, beamMat), b2 = new THREE.Mesh(beamGeo, beamMat); b2.rotation.y = Math.PI;
    pivot.add(b1, b2); group.add(pivot);
    addGlow(lx, ly + H + 2.4, lz, 0xffe0a0, 22, 0.9);
    anim.push((t) => { pivot.rotation.y = t * 0.6; });
  }

  // ------------------------------------------------------------ Sun Wheel --
  {
    const W = L.wheel, deckY = 0.6, hubY = deckY + W.hub;
    const wheel = new THREE.Group(); wheel.position.set(W.x, hubY, W.z);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.4, metalness: 0.5 });
    for (const dz of [-1.6, 1.6]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(W.r, 0.35, 6, 64), rimMat); rim.position.z = dz; wheel.add(rim);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(W.r * 0.35, 0.25, 6, 32), rimMat); inner.position.z = dz; wheel.add(inner);
    }
    const sp = new GeoBuilder();
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2;
      for (const dz of [-1.6, 1.6]) {
        const c = Math.cos(a), s = Math.sin(a), px = -s * 0.12, py = c * 0.12;
        sp.quad([c * 0 + px, s * 0 + py, dz], [c * W.r + px, s * W.r + py, dz], [c * W.r - px, s * W.r - py, dz], [-px, -py, dz], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.95, 0.94, 0.9], [0, 0, dz > 0 ? 1 : -1]);
        sp.quad([-px, -py, dz], [c * W.r - px, s * W.r - py, dz], [c * W.r + px, s * W.r + py, dz], [px, py, dz], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.95, 0.94, 0.9], [0, 0, dz > 0 ? -1 : 1]);
      }
    }
    wheel.add(new THREE.Mesh(sp.build(), white));
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 5, 12).rotateX(Math.PI / 2), rimMat); wheel.add(hub);
    // lights on the rim
    const lp = [], lc = [], cc = new THREE.Color();
    for (let k = 0; k < 96; k++) {
      const a = k / 96 * Math.PI * 2;
      for (const dz of [-1.6, 1.6]) { lp.push(Math.cos(a) * W.r, Math.sin(a) * W.r, dz * 1.2); cc.setHSL((k / 96 + 0.05) % 1, 0.8, 0.6); lc.push(cc.r, cc.g, cc.b); }
    }
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; for (let r = 4; r < W.r; r += 4) { lp.push(Math.cos(a) * r, Math.sin(a) * r, 1.9); lc.push(1, 0.85, 0.55); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
    wheel.add(new THREE.Points(lg, new THREE.PointsMaterial({ map: TX.glow, size: 3.2, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    group.add(wheel);
    // gondolas
    const gondolas = [];
    const gmat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0x553311 });
    const gcols = [0xe8553e, 0xf2c14e, 0x2f9c95, 0x3b6fb6, 0xe98aa1, 0x7cc36a];
    for (let k = 0; k < 24; k++) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 3.6).translate(0, -1.6, 0), gmat.clone());
      g.material.color.setHex(gcols[k % gcols.length]); g.castShadow = true;
      group.add(g); gondolas.push(g);
    }
    // A-frame legs
    const legs = new GeoBuilder();
    for (const dz of [-6, 6]) for (const sx of [-1, 1]) {
      const fx = W.x + sx * 14, fz = W.z + dz;
      const tx = W.x, tz = W.z + dz * 0.45;
      const n = [0, 0, 1];
      const p = (x, y, z) => [x, y, z];
      const L2 = 0.6;
      legs.quad(p(fx - L2, deckY, fz), p(fx + L2, deckY, fz), p(tx + L2, hubY, tz), p(tx - L2, hubY, tz), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.95, 0.94, 0.9]);
      legs.quad(p(fx + L2, deckY, fz), p(fx - L2, deckY, fz), p(tx - L2, hubY, tz), p(tx + L2, hubY, tz), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.95, 0.94, 0.9]);
      void n;
    }
    group.add(mesh(legs.build(), white));
    const v = new THREE.Vector3();
    anim.push((t) => {
      const rot = t * 0.05;
      wheel.rotation.z = rot;
      gondolas.forEach((g, k) => {
        const a = k / 24 * Math.PI * 2 + rot;
        v.set(Math.cos(a) * W.r, Math.sin(a) * W.r, 0);
        g.position.set(W.x + v.x, hubY + v.y, W.z);
      });
    });
  }

  // ------------------------------------------------- Cresthill Observatory --
  {
    const { x, z } = L.observatory;
    const y = city.terrainHeight(x, z);
    const base = new GeoBuilder();
    facadeWalls(base, x - 30, z - 8, x + 4, z + 8, y - 4, y + 7, 3.4, 3.5, [1, 0.98, 0.94]);
    base.topRect(x - 30, z - 8, x + 4, z + 8, y + 7, [0.9, 0.88, 0.84]);
    group.add(mesh(base.build(), bmats.stucco));
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 14, 32), new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.7 }));
    drum.position.set(x + 14, y + 3, z); drum.castShadow = true; group.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(13.6, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8e6e2, roughness: 0.25, metalness: 0.7 }));
    dome.position.set(x + 14, y + 10, z); dome.castShadow = true; group.add(dome);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(3, 15, 1).translate(0, 7, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.7, 0.4) }));
    slit.position.set(x + 14, y + 10, z + 12.6); slit.rotation.x = -0.55; group.add(slit);
    // terrace platform so it never floats
    const plat = new GeoBuilder(); plat.box(x - 36, y - 10, z - 22, x + 32, y - 3.4, z + 22, [0.86, 0.82, 0.74], 3);
    group.add(mesh(plat.build(), new THREE.MeshStandardMaterial({ vertexColors: true, map: TX.paving, roughness: 0.9 })));
    addGlow(x + 14, y + 30, z, 0xfff0d0, 8, 0.8);
  }

  // ------------------------------------------- Ironwharf cranes and a ship --
  {
    const cr = new GeoBuilder();
    const rng = new RNG(5);
    const cols = [[0.86, 0.36, 0.14], [0.9, 0.62, 0.15], [0.82, 0.82, 0.8]];
    for (let x = -1150; x < -300; x += 128) {
      if (x > -1090 && x < -990) continue;
      const c = cols[(rng.next() * cols.length) | 0];
      const zA = 620, zB = 636, H = 34;
      for (const lx of [x - 8, x + 8]) for (const lz of [zA, zB]) cr.box(lx - 0.7, PLATE_TOP, lz - 0.7, lx + 0.7, H, lz + 0.7, c);
      for (const lz of [zA, zB]) cr.box(x - 8.7, 10, lz - 0.6, x + 8.7, 11.4, lz + 0.6, c);
      cr.box(x - 2.2, H, zA - 16, x + 2.2, H + 3, 700, c);              // boom over the water
      cr.box(x - 3.5, H - 4, zA + 2, x + 3.5, H, zB - 2, [0.85, 0.85, 0.82]);  // machinery house
      cr.box(x - 0.5, H + 3, zA - 4, x + 0.5, H + 12, zA - 2, c);
    }
    // cargo ship moored along the quay
    const sx0 = -930, sx1 = -770, sz0 = 652, sz1 = 674;
    cr.box(sx0, -6, sz0, sx1, 5, sz1, [0.18, 0.24, 0.36], 4, true, false);
    cr.box(sx0, -6, sz0 - 0.05, sx1, -1.2, sz1 + 0.05, [0.55, 0.16, 0.12], 4, false);
    cr.box(sx0 - 14, -6, sz0 + 3, sx0, 5, sz1 - 3, [0.18, 0.24, 0.36]);
    cr.box(sx1 - 22, 5, sz0 + 2, sx1 - 6, 19, sz1 - 2, [0.95, 0.94, 0.9]);
    cr.box(sx1 - 16, 19, sz0 + 9, sx1 - 12, 26, sz1 - 9, [0.85, 0.3, 0.15]);
    for (let x = sx0 + 4; x < sx1 - 28; x += 12.5) for (let k = 0; k < 3; k++) {
      const cc = [[0.72, 0.25, 0.18], [0.18, 0.42, 0.55], [0.85, 0.55, 0.17], [0.25, 0.5, 0.3]][(rng.next() * 4) | 0];
      cr.box(x, 5 + k * 2.6, sz0 + 2, x + 12, 7.5 + k * 2.6, sz1 - 2, cc);
    }
    group.add(mesh(cr.build(), white));
  }

  // ------------------------------------------------------- sailboats -----
  {
    const hullG = new GeoBuilder(), sailG = new GeoBuilder();
    const L2 = 9, B2 = 1.6;
    const pts = [[0, 0.9, -L2 / 2], [B2, 0.9, -L2 * 0.2], [B2 * 0.8, 0.9, L2 / 2], [-B2 * 0.8, 0.9, L2 / 2], [-B2, 0.9, -L2 * 0.2]];
    const low = pts.map(p => [p[0] * 0.6, -0.4, p[2] * 0.85]);
    const hc = [0.95, 0.94, 0.9];
    for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; hullG.quad(low[i], low[j], pts[j], pts[i], [[0, 0], [1, 0], [1, 1], [0, 1]], hc); }
    hullG.tri(pts[0], pts[2], pts[1], [[0, 0], [1, 0], [1, 1]], [0.7, 0.55, 0.4]); hullG.tri(pts[0], pts[3], pts[2], [[0, 0], [1, 0], [1, 1]], [0.7, 0.55, 0.4]); hullG.tri(pts[0], pts[4], pts[3], [[0, 0], [1, 0], [1, 1]], [0.7, 0.55, 0.4]);
    hullG.box(-0.08, 0.9, -1.2, 0.08, 12, -1.0, [0.3, 0.3, 0.3]);
    sailG.tri([0, 1.6, -1.0], [0, 11.5, -1.1], [0, 1.6, 3.6], [[0, 0], [1, 0], [1, 1]], [1, 1, 1]);
    sailG.tri([0, 1.6, -1.3], [0, 10.5, -1.3], [0, 1.6, -4.2], [[0, 0], [1, 0], [1, 1]], [1, 1, 1]);
    const hullGeo = hullG.build(), sailGeo = sailG.build();
    const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    const sailCols = [0xfff6e8, 0xf6e2c8, 0xffffff, 0xe8f0f4, 0xf2c2a8];
    const routes = [[100, 1000, 250, 110], [1100, 950, 160, 90], [-320, 920, 200, 70], [320, 1340, 250, 80], [1150, 1300, 200, 120], [-60, 1250, 180, 90], [-600, 1100, 220, 100]];
    const boats = routes.map((r, i) => {
      const g = new THREE.Group();
      const h = new THREE.Mesh(hullGeo, hullMat), sl = new THREE.Mesh(sailGeo, new THREE.MeshStandardMaterial({ color: sailCols[i % sailCols.length], roughness: 0.8, side: THREE.DoubleSide }));
      h.castShadow = sl.castShadow = true;
      g.add(h, sl); group.add(g);
      return { g, r, ph: i * 1.7, sp: 0.018 + (i % 3) * 0.006, dir: i % 2 ? 1 : -1 };
    });
    anim.push((t) => {
      for (const b of boats) {
        const a = b.ph + t * b.sp * b.dir;
        const x = b.r[0] + Math.cos(a) * b.r[2], z = b.r[1] + Math.sin(a) * b.r[3];
        const dx = -Math.sin(a) * b.r[2] * b.dir, dz = Math.cos(a) * b.r[3] * b.dir;
        b.g.position.set(x, -1.5 + Math.sin(t * 1.3 + b.ph) * 0.12, z);
        b.g.rotation.set(Math.sin(t * 0.9 + b.ph) * 0.04, Math.atan2(-dx, -dz), 0.12 * b.dir);
      }
    });
  }

  return { group, update: (t) => anim.forEach(f => f(t)) };
}
