/**
 * Solmara: Sun & Sirens — 100% Procedural Web Audio Game Sound Engine.
 * Synthesizes dynamic multi-class car engines, turbo whine, tire drift screech,
 * metallic crashes, European two-tone police sirens, gunshots, explosions, cash chimes,
 * mission fanfares, and an adaptive high-heat chase bass pulse — zero external files!
 */

import { clamp } from '../city/config.js';

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.unlocked = false;

    // Continuous oscillators (created lazily on first user gesture!)
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;

    this.screechGain = null;
    this.screechFilter = null;

    this.sirenOsc = null;
    this.sirenGain = null;
    this.sirenPhase = 0;

    // Dynamic chase bass pulse timer
    this.beatAccum = 0;
    this.beatStep = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.unlocked = true;
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.enabled ? 0.34 : 0.0;
    master.connect(ctx.destination);

    // 2-second white noise buffer shared across crashes, screech, gunfire & explosions
    const bufLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

    // 1. Continuous Car Engine Synth (sawtooth + sub triangle through resonant lowpass)
    const eng1 = ctx.createOscillator();
    eng1.type = 'sawtooth';
    eng1.frequency.value = 55;
    const eng2 = ctx.createOscillator();
    eng2.type = 'triangle';
    eng2.frequency.value = 110;

    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 220;
    engFilter.Q.value = 2.2;

    const engGain = ctx.createGain();
    engGain.gain.value = 0.0;

    eng1.connect(engFilter);
    eng2.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(master);
    eng1.start();
    eng2.start();

    // 2. Continuous Tire Screech (bandpassed noise)
    const scSrc = ctx.createBufferSource();
    scSrc.buffer = noiseBuf;
    scSrc.loop = true;
    const scFilter = ctx.createBiquadFilter();
    scFilter.type = 'bandpass';
    scFilter.frequency.value = 1350;
    scFilter.Q.value = 7.5;
    const scGain = ctx.createGain();
    scGain.gain.value = 0.0;
    scSrc.connect(scFilter);
    scFilter.connect(scGain);
    scGain.connect(master);
    scSrc.start();

    // 3. Continuous Police Siren (European Riviera hi-lo / wail)
    const sirOsc = ctx.createOscillator();
    sirOsc.type = 'sawtooth';
    sirOsc.frequency.value = 660;
    const sirFilter = ctx.createBiquadFilter();
    sirFilter.type = 'bandpass';
    sirFilter.frequency.value = 900;
    sirFilter.Q.value = 1.6;
    const sirGain = ctx.createGain();
    sirGain.gain.value = 0.0;
    sirOsc.connect(sirFilter);
    sirFilter.connect(sirGain);
    sirGain.connect(master);
    sirOsc.start();

    this.ctx = ctx;
    this.master = master;
    this.noiseBuffer = noiseBuf;
    this.engineOsc1 = eng1;
    this.engineOsc2 = eng2;
    this.engineFilter = engFilter;
    this.engineGain = engGain;
    this.screechFilter = scFilter;
    this.screechGain = scGain;
    this.sirenOsc = sirOsc;
    this.sirenGain = sirGain;
    this.unlocked = true;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.34 : 0.0, this.ctx.currentTime, 0.08);
    }
  }

  toggle() {
    this.unlock();
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  /** Update continuous engine, drift screech, siren proximity & dynamic chase bass */
  update(dt, { inVehicle = false, speed = 0, maxSpeed = 35, throttle = 0, driftAmount = 0, vehicleType = 'sedan', turboActive = false, sirenIntensity = 0, chaseIntensity = 0, paused = false }) {
    if (!this.ctx || !this.unlocked || !this.enabled) return;
    const now = this.ctx.currentTime;

    if (paused) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      this.sirenGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    // 1. Engine pitch & filter
    if (inVehicle) {
      const speedNorm = clamp(Math.abs(speed) / Math.max(12, maxSpeed), 0, 1.3);
      // Simulated 4-gear sawtooth RPM curve
      const gearFrac = (speedNorm * 3.2) % 1.0;
      const rpm = clamp(0.22 + speedNorm * 0.55 + gearFrac * 0.32 + Math.abs(throttle) * 0.14 + (turboActive ? 0.28 : 0), 0.18, 1.5);
      const baseHz = (vehicleType === 'truck' || vehicleType === 'bus') ? 38 : (vehicleType === 'conv' || vehicleType === 'hyper') ? 68 : 54;
      const f1 = baseHz * (0.85 + rpm * 2.35);
      this.engineOsc1.frequency.setTargetAtTime(f1, now, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(f1 * (turboActive ? 3.0 : 2.02), now, 0.05);
      this.engineFilter.frequency.setTargetAtTime(180 + rpm * 640 + (turboActive ? 450 : 0), now, 0.06);
      this.engineGain.gain.setTargetAtTime(0.11 + Math.abs(throttle) * 0.09 + (turboActive ? 0.08 : 0), now, 0.06);
    } else {
      this.engineGain.gain.setTargetAtTime(0.0, now, 0.08);
    }

    // 2. Drift tire screech
    const sc = inVehicle ? clamp(driftAmount, 0, 1) : 0;
    this.screechGain.gain.setTargetAtTime(sc * 0.16, now, 0.04);
    this.screechFilter.frequency.setTargetAtTime(1150 + sc * 520, now, 0.05);

    // 3. Police Siren (classic Mediterranean two-tone hi-lo alternating cleanly!)
    if (sirenIntensity > 0.02) {
      this.sirenPhase += dt * 1.65;
      const hi = Math.sin(this.sirenPhase * Math.PI * 2) > 0;
      const freq = hi ? 785 : 590;
      this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.022);
      this.sirenGain.gain.setTargetAtTime(clamp(sirenIntensity, 0, 1) * 0.14, now, 0.08);
    } else {
      this.sirenGain.gain.setTargetAtTime(0.0, now, 0.12);
    }

    // 4. Subtle driving synth bassline pulse when actively chased at 2+ stars!
    if (chaseIntensity > 0.1) {
      const bpm = 122 + chaseIntensity * 14;
      const stepSec = 60 / bpm / 2; // 8th notes
      this.beatAccum += dt;
      if (this.beatAccum >= stepSec) {
        this.beatAccum -= stepSec;
        const pattern = [55, 55, 65.41, 55, 73.42, 65.41, 55, 49.0]; // A1 minor Riviera chase groove
        const hz = pattern[this.beatStep % pattern.length];
        this.beatStep++;
        this._playChaseBass(hz, stepSec * 0.8, 0.06 + chaseIntensity * 0.06);
      }
    }
  }

  _playChaseBass(hz, dur, vol) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(hz, now);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(340, now);
    flt.frequency.exponentialRampToValueAtTime(110, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playCrash(severity = 0.5) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const s = clamp(severity, 0.15, 1.0);

    // Metallic crunch noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(420 + s * 600, now);
    flt.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32 * s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18 + s * 0.22);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.45);

    // Low impact thump
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.40 * s, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playGunshot(type = 'pistol') {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const isSmg = type === 'smg';
    const isEnemy = type === 'enemy';

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(isSmg ? 1450 : isEnemy ? 950 : 1120, now);
    flt.Q.value = 0.8;
    const g = this.ctx.createGain();
    const vol = isEnemy ? 0.18 : isSmg ? 0.24 : 0.34;
    const dur = isSmg ? 0.075 : 0.13;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + dur + 0.02);

    const punch = this.ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(isSmg ? 210 : 165, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + 0.08);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(vol * 0.8, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    punch.connect(pg);
    pg.connect(this.master);
    punch.start(now);
    punch.stop(now + 0.1);
  }

  playMelee() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playExplosion() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(850, now);
    flt.frequency.exponentialRampToValueAtTime(95, now + 0.95);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 1.1);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.65);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.60, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    sub.connect(sg);
    sg.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.72);
  }

  playHorn(isPolice = false) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const freqs = isPolice ? [620, 780] : [370, 466];
    for (const hz of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, now);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 1100;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.30);
    }
  }

  playPickup(big = false) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880.0];
    notes.forEach((hz, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, now + idx * 0.065);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now + idx * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.24);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.26);
    });
  }

  playMissionComplete() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((hz, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, now + i * 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.26, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.55);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.58);
    });
  }

  playWantedSting() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [440, 523.25].forEach((hz, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, now + i * 0.09);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 1200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.22);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.25);
    });
  }

  playOutcomeSting() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [220, 196, 164.81, 130.81].forEach((hz, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, now + i * 0.14);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 600;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.20, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.55);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.58);
    });
  }

  playHydraulicsHop() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playRampDrop() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [280, 420, 620].forEach((hz, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, now + i * 0.045);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.16);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.18);
    });
  }

  playCarDoor() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);
  }
}
