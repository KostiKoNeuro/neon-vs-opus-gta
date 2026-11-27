/**
 * Procedural Web Audio Coastal & Living City Soundscape for Solmara (100% synthesized).
 * Blends ocean surf swells, warm distant boulevard hum during the day, and gentle
 * Mediterranean evening breeze & soft night crickets after sunset.
 * Stays silent until toggled via 'M' so browser autoplay policies never throw errors.
 */

export class AmbientAudio {
  constructor() {
    this.ctx = null;
    this.gain = null;
    this.cityGain = null;
    this.cricketGain = null;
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

    // 4-second seamless pink-tinted noise buffer for coastal surf & soft urban air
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

    // 1. Coastal surf swell layer
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = buf;
    surfSrc.loop = true;
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 340;
    surfFilter.Q.value = 0.7;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.125;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 175;
    lfo.connect(lfoGain);
    lfoGain.connect(surfFilter.frequency);

    surfSrc.connect(surfFilter);
    surfFilter.connect(master);

    // 2. Soft distant living city traffic bed (low warm hum, louder near street level & rush hour)
    const citySrc = ctx.createBufferSource();
    citySrc.buffer = buf;
    citySrc.loop = true;
    const cityBand = ctx.createBiquadFilter();
    cityBand.type = 'bandpass';
    cityBand.frequency.value = 185;
    cityBand.Q.value = 0.9;
    const cityGain = ctx.createGain();
    cityGain.gain.value = 0.22;
    citySrc.connect(cityBand);
    cityBand.connect(cityGain);
    cityGain.connect(master);

    // 3. Subtle warm Mediterranean night cricket shimmer (fades in smoothly after sunset!)
    const cricketOsc = ctx.createOscillator();
    cricketOsc.type = 'sine';
    cricketOsc.frequency.value = 4150;
    const pulseLfo = ctx.createOscillator();
    pulseLfo.frequency.value = 4.6;
    const pulseDepth = ctx.createGain();
    pulseDepth.gain.value = 0.015;
    const cricketGain = ctx.createGain();
    cricketGain.gain.value = 0.0;
    pulseLfo.connect(pulseDepth);
    pulseDepth.connect(cricketGain.gain);
    cricketOsc.connect(cricketGain);
    cricketGain.connect(master);

    surfSrc.start();
    citySrc.start();
    lfo.start();
    cricketOsc.start();
    pulseLfo.start();

    this.ctx = ctx;
    this.gain = master;
    this.cityGain = cityGain;
    this.cricketGain = cricketGain;
  }

  updateAtmosphere(nightFactor, cameraY) {
    if (!this.enabled || !this.ctx) return;
    const streetProximity = Math.max(0.18, Math.min(1.0, 1.0 - (cameraY - 4) / 140));
    const targetCity = (0.14 + (1.0 - nightFactor * 0.5) * 0.24) * streetProximity;
    const targetCricket = nightFactor * 0.022 * streetProximity;
    const now = this.ctx.currentTime;
    this.cityGain.gain.setTargetAtTime(targetCity, now, 0.25);
    this.cricketGain.gain.setTargetAtTime(targetCricket, now, 0.35);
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
    this.gain.gain.linearRampToValueAtTime(this.enabled ? 0.15 : 0.0, now + 0.6);
  }
}
