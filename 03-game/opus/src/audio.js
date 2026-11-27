// Procedural ambient sound: surf, a soft city hum and the odd gull.
// Starts after the first user gesture (browser autoplay rules). M toggles.
export class Ambience {
  constructor() { this.ctx = null; this.on = true; this.started = false; }
  start() {
    if (this.started) return;
    this.started = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.on ? 0.5 : 0; this.master.connect(ctx.destination);
    // brown noise buffer
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const noise = (gainValue, freq, q = 0.7) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gainValue;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
      return { g, f };
    };
    // surf: noise with slow swells
    this.surf = noise(0.0, 700);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.11; lg.gain.value = 250; lfo.connect(lg); lg.connect(this.surf.f.frequency); lfo.start();
    // city hum
    this.hum = noise(0.0, 180, 0.3);
    this.gullTimer = 4;
  }
  toggle() { this.on = !this.on; if (this.master) this.master.gain.setTargetAtTime(this.on ? 0.5 : 0, this.ctx.currentTime, 0.3); }
  gull() {
    const ctx = this.ctx, t = ctx.currentTime;
    for (let k = 0; k < 2 + (Math.random() * 3 | 0); k++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      const t0 = t + k * 0.32, f0 = 1500 + Math.random() * 500;
      o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f0 * 0.62, t0 + 0.26);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.035 * this.sea, t0 + 0.04); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.3);
      o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.32);
    }
  }
  // seaness: 0..1 closeness to water; alt: camera altitude
  update(dt, seaness, alt) {
    if (!this.ctx || !this.surf) return;
    const t = this.ctx.currentTime;
    this.sea = seaness;
    const high = Math.min(1, alt / 600);
    this.surf.g.gain.setTargetAtTime(0.05 + 0.5 * seaness * (1 - high * 0.7), t, 0.5);
    this.hum.g.gain.setTargetAtTime((1 - seaness) * 0.35 * (1 - high * 0.6) + 0.04, t, 0.5);
    this.gullTimer -= dt;
    if (this.gullTimer < 0) { this.gullTimer = 5 + Math.random() * 12; if (seaness > 0.25 && this.on) this.gull(); }
  }
}
