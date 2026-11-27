// Tiny geometry builder: pushes quads/triangles with uv + vertex colour, then
// produces a BufferGeometry. Used to merge thousands of boxes into few draws.
import * as THREE from 'three';

export class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.v = 0; this.yOff = 0; }
  get empty() { return this.v === 0; }
  vert(x, y, z, nx, ny, nz, u, v, col) {
    this.p.push(x, y + this.yOff, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(col[0], col[1], col[2]);
    return this.v++;
  }
  // 4 points CCW seen from the front; uvs array of 4 [u,v]
  quad(a, b, c, d, uv, col, normal) {
    const nrm = normal || faceNormal(a, b, c);
    const i0 = this.vert(a[0], a[1], a[2], nrm[0], nrm[1], nrm[2], uv[0][0], uv[0][1], col);
    this.vert(b[0], b[1], b[2], nrm[0], nrm[1], nrm[2], uv[1][0], uv[1][1], col);
    this.vert(c[0], c[1], c[2], nrm[0], nrm[1], nrm[2], uv[2][0], uv[2][1], col);
    this.vert(d[0], d[1], d[2], nrm[0], nrm[1], nrm[2], uv[3][0], uv[3][1], col);
    this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  tri(a, b, c, uv, col) {
    const nrm = faceNormal(a, b, c);
    const i0 = this.vert(a[0], a[1], a[2], nrm[0], nrm[1], nrm[2], uv[0][0], uv[0][1], col);
    this.vert(b[0], b[1], b[2], nrm[0], nrm[1], nrm[2], uv[1][0], uv[1][1], col);
    this.vert(c[0], c[1], c[2], nrm[0], nrm[1], nrm[2], uv[2][0], uv[2][1], col);
    this.i.push(i0, i0 + 1, i0 + 2);
  }
  // horizontal rectangle facing up, world-mapped uv (scale = metres per texture repeat)
  topRect(x0, z0, x1, z1, y, col, scale = 4, flipDown = false) {
    const uv = [[x0 / scale, -z1 / scale], [x1 / scale, -z1 / scale], [x1 / scale, -z0 / scale], [x0 / scale, -z0 / scale]];
    if (!flipDown) this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], uv, col, [0, 1, 0]);
    else this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], uv, col, [0, -1, 0]);
  }
  // vertical walls of an axis-aligned box. uvFn(along0, along1, y0, y1, wallLen) -> 4 uvs
  walls(x0, z0, x1, z1, y0, y1, col, uvFn, sides = 15) {
    const W = x1 - x0, D = z1 - z0;
    if (sides & 1) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uvFn(0, W, y0, y1, W, 0), col, [0, 0, 1]);   // south
    if (sides & 2) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], uvFn(0, W, y0, y1, W, 1), col, [0, 0, -1]);  // north
    if (sides & 4) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], uvFn(0, D, y0, y1, D, 2), col, [1, 0, 0]);   // east
    if (sides & 8) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], uvFn(0, D, y0, y1, D, 3), col, [-1, 0, 0]);  // west
  }
  box(x0, y0, z0, x1, y1, z1, col, scale = 4, top = true, bottom = false) {
    const f = (a0, a1, b0, b1) => [[a0 / scale, b0 / scale], [a1 / scale, b0 / scale], [a1 / scale, b1 / scale], [a0 / scale, b1 / scale]];
    this.walls(x0, z0, x1, z1, y0, y1, col, (a0, a1, b0, b1) => f(a0, a1, b0, b1));
    if (top) this.topRect(x0, z0, x1, z1, y1, col, scale);
    if (bottom) this.topRect(x0, z0, x1, z1, y0, col, scale, true);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.v > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

export function faceNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

// A set of builders bucketed by spatial chunk so frustum culling still works.
export class ChunkedBuilder {
  constructor(size = 1000) { this.size = size; this.map = new Map(); }
  at(x, z) {
    const k = Math.floor(x / this.size) + ',' + Math.floor(z / this.size);
    let b = this.map.get(k); if (!b) { b = new GeoBuilder(); this.map.set(k, b); }
    return b;
  }
  meshes(material, { cast = true, receive = true } = {}) {
    const out = [];
    for (const b of this.map.values()) {
      if (b.empty) continue;
      const m = new THREE.Mesh(b.build(), material);
      m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false;
      out.push(m);
    }
    return out;
  }
}
