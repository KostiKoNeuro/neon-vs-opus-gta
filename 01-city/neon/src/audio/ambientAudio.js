/**
 * Procedural Web Audio Coastal Soundscape for Solmara (100% synthesized in code).
 * Gently blends filtered ocean surf waves and soft golden-hour harbor breeze.
 * Stays silent until toggled via 'M' so browser autoplay policies never throw errors.
 */

export class AmbientAudio {
  constructor() {
    this.ctx = null;
    this.gain = null;
    this.enabled = false;
  }

  _init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    // 4-second seamless pink-tinted noise buffer for coastal surf & warm breeze
    const bufLen = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.012) * 1.4;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = buf;
    noiseSrc.loop = true;

    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 340;
    surfFilter.Q.value = 0.7;

    // Slow LFO gently swells ocean waves every ~8 seconds
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.125;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 175;
    lfo.connect(lfoGain);
    lfoGain.connect(surfFilter.frequency);

    noiseSrc.connect(surfFilter);
    surfFilter.connect(master);

    noiseSrc.start();
    lfo.start();

    this.ctx = ctx;
    this.gain = master;
  }

  toggle() {
    this._init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.linearRampToValueAtTime(this.enabled ? 0.14 : 0.0, now + 0.6);
  }
}
