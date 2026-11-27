// Distance culling for the city's static instanced meshes (trees, lamps,
// benches, umbrellas, crates, signal poles...). They used to be drawn
// city-wide every frame; in game only the instances within a radius of the
// camera are packed into the buffers (re-packed when the camera has moved).
import * as THREE from 'three';

export class InstanceCuller {
  constructor(scene, exclude = []) {
    this.list = [];
    const ex = new Set(exclude.filter(Boolean));
    scene.traverse(o => {
      if (!o.isInstancedMesh || ex.has(o) || o.count < 24) return;
      if (o.instanceMatrix.usage !== THREE.StaticDrawUsage) return;
      const n = o.count;
      const mats = o.instanceMatrix.array.slice(0, n * 16);
      const cols = o.instanceColor ? o.instanceColor.array.slice(0, n * 3) : null;
      const xz = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { xz[i * 2] = mats[i * 16 + 12]; xz[i * 2 + 1] = mats[i * 16 + 14]; }
      this.list.push({ o, n, mats, cols, xz });
    });
    this.cx = 1e9; this.cz = 1e9; this.R = 0;
  }
  // R = 0 restores everything
  update(cam, R) {
    const x = cam.position.x, z = cam.position.z;
    if (R === this.R && (R === 0 || Math.hypot(x - this.cx, z - this.cz) < R * 0.12)) return;
    this.cx = x; this.cz = z; this.R = R;
    const R2 = R * R;
    for (const L of this.list) {
      const { o, n, mats, cols, xz } = L, M = o.instanceMatrix.array, C = cols ? o.instanceColor.array : null;
      let k = 0;
      for (let i = 0; i < n; i++) {
        if (R) { const dx = xz[i * 2] - x, dz = xz[i * 2 + 1] - z; if (dx * dx + dz * dz > R2) continue; }
        if (k !== i) { M.set(mats.subarray(i * 16, i * 16 + 16), k * 16); if (C) C.set(cols.subarray(i * 3, i * 3 + 3), k * 3); }
        else if (R === 0 || true) { M.set(mats.subarray(i * 16, i * 16 + 16), k * 16); if (C) C.set(cols.subarray(i * 3, i * 3 + 3), k * 3); }
        k++;
      }
      o.count = k; o.instanceMatrix.needsUpdate = true; if (C) o.instanceColor.needsUpdate = true;
    }
  }
}
