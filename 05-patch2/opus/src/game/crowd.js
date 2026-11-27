// Close-up crowd (stage 4): the pedestrians nearest to the camera are drawn as
// animated skinned models (Quaternius, CC0); everyone further away stays on the
// cheap GPU-animated instances. People keep their look while they are close.
import * as THREE from 'three';
import { MODELS, Character, PED_KINDS } from './models.js';

export class Crowd {
  constructor(game, max = 14) {
    this.g = game; this.max = max; this.slots = []; this.t = 0;
    this.on = MODELS.ready && PED_KINDS.every(k => MODELS.chars[k]);
    if (!this.on) return;
    this.group = new THREE.Group(); this.group.name = 'crowd'; game.scene.add(this.group);
    for (let i = 0; i < max; i++) {
      const kind = PED_KINDS[i % PED_KINDS.length];
      const ch = new Character(kind); ch.root.visible = false; this.group.add(ch.root);
      this.slots.push({ ch, w: null, kind });
    }
    this.radius = 36;
  }
  setMax(n) { this.limit = Math.min(this.max, n); }
  update(dt) {
    if (!this.on) return;
    const P = this.g.people, cam = this.g.camera.position;
    const limit = this.limit ?? this.max;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.3;
      // nearest candidates
      const R = this.radius, cand = [];
      for (const w of P.list) {
        if (!w.active || w.mode === 'sit' || w.mode === 'lie') continue;
        const dx = w.x - cam.x, dz = w.z - cam.z; if (Math.abs(dx) > R || Math.abs(dz) > R) continue;
        const d = dx * dx + dz * dz; if (d > R * R) continue;
        cand.push([d, w]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      const want = new Set(cand.slice(0, limit).map(c => c[1]));
      // free slots whose person left the bubble
      for (const s of this.slots) if (s.w && !want.has(s.w)) { s.w.hi = null; s.w = null; s.ch.root.visible = false; }
      for (const w of want) {
        if (w.hi) continue;
        // prefer a slot of the person's own kind so they keep their look
        const kind = w.kindPref || (w.kindPref = PED_KINDS[(w.i * 7 + 3) % PED_KINDS.length]);
        let s = this.slots.find(q => !q.w && q.kind === kind) || this.slots.find(q => !q.w);
        if (!s) break;
        s.w = w; w.hi = s; s.ch.root.visible = true; s.ch.play('idle', 0); s.state = '';
      }
    }
    for (const s of this.slots) {
      const w = s.w; if (!w) continue;
      if (!w.active) { w.hi = null; s.w = null; s.ch.root.visible = false; continue; }
      const r = s.ch.root;
      r.position.set(w.x, w.y || 0.15, w.z);
      r.rotation.set(0, w.heading, 0);
      r.scale.setScalar(w.scale || 1);
      const ch = s.ch;
      if (w.mode === 'knock' || w.mode === 'down') ch.play('die', 0.1);
      else if (w.mode === 'flee') { ch.play('run', 0.15); ch.speed(Math.max(0.8, (w.speed || 5) / 6)); }
      else if (w.speed > 0.2) { ch.play('walk', 0.25); ch.speed(Math.max(0.5, w.speed / (1.75 * (w.scale || 1)))); }
      else if (w.chat) ch.play((w.i % 3) === 0 ? 'wave' : 'idle', 0.4);
      else ch.play('idle', 0.3);
      ch.update(dt);
    }
  }
}
