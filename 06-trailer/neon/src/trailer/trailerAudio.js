/**
 * Solmara: Sun & Sirens — Procedural Web Audio Trailer Score & Synchronized SFX Engine.
 *
 * 120 BPM (0.500s / beat, 2.000s / bar) 66-second 4-act cinematic Riviera crime score:
 *   Act I   (0–16s, Bars 1–8)   : Lush Mediterranean nylon-plucked Am9-F-Dm-E7 arpeggios, warm pad, surf, snare build
 *   Act II  (16–34s, Bars 9–17) : Punchy synthwave crime drop — deep kick, gated reverb snare, pumping octave bass, BRAAAM brass
 *   Act III (34–54s, Bars 18–27): Free Mode pivot, beat-synced stunt cuts, 0.28x slow-mo airborne pad drop, climax crescendo
 *   Act IV  (54–66s, Bars 28–33): Dramatic breath sub-boom + echoing siren -> Grand Solmara Logo heroic brass & warm resolution
 *
 * Synchronized directly to the TrailerDirector's deterministic clock so every cut, impact,
 * drift screech, engine roar, gunshot burst, siren fly-by, and logo sting lands on the beat!
 */

import { clamp } from '../city/config.js';

const BPM = 120;
const BEAT_SEC = 60 / BPM;       // 0.500s
const STEP_SEC = BEAT_SEC / 4;   // 0.125s (16th-note grid!)

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export class TrailerAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.reverbSend = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.active = false;

    // Continuous modulated SFX voices (engine, tire screech, siren, heli rotor, surf)
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;

    this.screechFilter = null;
    this.screechGain = null;

    this.sirenOsc = null;
    this.sirenFilter = null;
    this.sirenGain = null;

    this.rotorFilter = null;
    this.rotorGain = null;

    this.surfFilter = null;
    this.surfGain = null;

    // Deterministic 16th-note step cursor
    this.lastStepIdx = -1;
    this.sirenPhase = 0;
    this._gestureHandler = null;
  }

  _initContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();

    // Master Limiter / Compressor so brass + explosions + bass hit hard without ever clipping!
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -13;
    comp.knee.value = 14;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;

    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(comp);
    comp.connect(ctx.destination);

    const musicBus = ctx.createGain();
    musicBus.gain.value = 0.78;
    musicBus.connect(master);

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.85;
    sfxBus.connect(master);

    // Algorithmic Stereo Cinema Hall Reverb (2.2s smooth exponential decay!)
    const revLen = Math.floor(ctx.sampleRate * 2.2);
    const revBuf = ctx.createBuffer(2, revLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = revBuf.getChannelData(ch);
      let seed = 1337 + ch * 9973;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return (seed / 4294967296) * 2 - 1;
      };
      let lp = 0;
      for (let i = 0; i < revLen; i++) {
        const u = i / revLen;
        const env = Math.pow(1 - u, 2.75) * Math.min(1, i / (ctx.sampleRate * 0.018));
        lp = lp * 0.62 + rand() * 0.38;
        d[i] = lp * env;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = revBuf;
    const revGain = ctx.createGain();
    revGain.gain.value = 0.34;
    convolver.connect(revGain);
    revGain.connect(master);

    // Shared Deterministic White Noise Buffer (2.5s)
    const nLen = Math.floor(ctx.sampleRate * 2.5);
    const noiseBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    let nSeed = 424242;
    for (let i = 0; i < nLen; i++) {
      nSeed = (nSeed * 1664525 + 1013904223) >>> 0;
      nd[i] = (nSeed / 4294967296) * 2 - 1;
    }

    // 1. Continuous Supercar Engine (dual sawtooth + harmonic triangle)
    const eng1 = ctx.createOscillator();
    eng1.type = 'sawtooth';
    eng1.frequency.value = 65;
    const eng2 = ctx.createOscillator();
    eng2.type = 'triangle';
    eng2.frequency.value = 130;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 280;
    engFilter.Q.value = 2.6;
    const engGain = ctx.createGain();
    engGain.gain.value = 0.0;
    eng1.connect(engFilter);
    eng2.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(sfxBus);
    eng1.start();
    eng2.start();

    // 2. Continuous Tire Drift Screech
    const scSrc = ctx.createBufferSource();
    scSrc.buffer = noiseBuf;
    scSrc.loop = true;
    const scFilter = ctx.createBiquadFilter();
    scFilter.type = 'bandpass';
    scFilter.frequency.value = 1380;
    scFilter.Q.value = 8.0;
    const scGain = ctx.createGain();
    scGain.gain.value = 0.0;
    scSrc.connect(scFilter);
    scFilter.connect(scGain);
    scGain.connect(sfxBus);
    scSrc.start();

    // 3. Continuous Mediterranean Two-Tone Siren (fed slightly into reverb for epic canyon echo!)
    const sirOsc = ctx.createOscillator();
    sirOsc.type = 'sawtooth';
    sirOsc.frequency.value = 660;
    const sirFilter = ctx.createBiquadFilter();
    sirFilter.type = 'bandpass';
    sirFilter.frequency.value = 920;
    sirFilter.Q.value = 1.9;
    const sirGain = ctx.createGain();
    sirGain.gain.value = 0.0;
    sirOsc.connect(sirFilter);
    sirFilter.connect(sirGain);
    sirGain.connect(sfxBus);
    sirGain.connect(convolver);
    sirOsc.start();

    // 4. Continuous Helicopter Rotor Pulse (low bandpassed noise modulated by LFO)
    const rotSrc = ctx.createBufferSource();
    rotSrc.buffer = noiseBuf;
    rotSrc.loop = true;
    const rotFilter = ctx.createBiquadFilter();
    rotFilter.type = 'lowpass';
    rotFilter.frequency.value = 190;
    rotFilter.Q.value = 2.4;
    const rotGain = ctx.createGain();
    rotGain.gain.value = 0.0;
    rotSrc.connect(rotFilter);
    rotFilter.connect(rotGain);
    rotGain.connect(sfxBus);
    rotSrc.start();

    // 5. Warm Coastal Surf / Air Bed (for opening sunrise & final breath)
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = noiseBuf;
    surfSrc.loop = true;
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 320;
    const surfGain = ctx.createGain();
    surfGain.gain.value = 0.0;
    surfSrc.connect(surfFilter);
    surfFilter.connect(surfGain);
    surfGain.connect(sfxBus);
    surfSrc.start();

    this.ctx = ctx;
    this.master = master;
    this.musicBus = musicBus;
    this.sfxBus = sfxBus;
    this.reverbSend = convolver;
    this.noiseBuffer = noiseBuf;
    this.engineOsc1 = eng1;
    this.engineOsc2 = eng2;
    this.engineFilter = engFilter;
    this.engineGain = engGain;
    this.screechFilter = scFilter;
    this.screechGain = scGain;
    this.sirenOsc = sirOsc;
    this.sirenFilter = sirFilter;
    this.sirenGain = sirGain;
    this.rotorFilter = rotFilter;
    this.rotorGain = rotGain;
    this.surfFilter = surfFilter;
    this.surfGain = surfGain;
    return true;
  }

  start() {
    this.active = true;
    this.lastStepIdx = -1;
    this.sirenPhase = 0;

    if (!this._initContext()) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(0.001, now);
    this.master.gain.linearRampToValueAtTime(this.enabled ? 0.52 : 0.0, now + 0.35);

    // If launched via URL param without a gesture, resume smoothly on any pointer/key touch
    if (!this._gestureHandler) {
      this._gestureHandler = () => {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      };
      window.addEventListener('pointerdown', this._gestureHandler, { passive: true });
      window.addEventListener('keydown', this._gestureHandler, { passive: true });
    }
  }

  stop() {
    this.active = false;
    this.lastStepIdx = -1;
    if (this._gestureHandler) {
      window.removeEventListener('pointerdown', this._gestureHandler);
      window.removeEventListener('keydown', this._gestureHandler);
      this._gestureHandler = null;
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.0, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.0, now, 0.04);
    this.screechGain.gain.setTargetAtTime(0.0, now, 0.04);
    this.sirenGain.gain.setTargetAtTime(0.0, now, 0.04);
    this.rotorGain.gain.setTargetAtTime(0.0, now, 0.04);
    this.surfGain.gain.setTargetAtTime(0.0, now, 0.04);
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.enabled && this.active ? 0.52 : 0.0, this.ctx.currentTime, 0.06);
    }
  }

  /** Advance beat-locked music sequencer & continuous foley levels */
  update(trailerTime, dt, continuous = {}) {
    if (!this.active || !this.ctx || !this.enabled) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;

    // Graceful cinema audio tail fade-out synchronized with the final black screen fade (64.4s -> 65.85s)
    if (trailerTime > 64.4) {
      const tail = clamp(1 - (trailerTime - 64.4) / 1.45, 0, 1);
      this.master.gain.setTargetAtTime(0.52 * tail, now, 0.05);
    }

    // 1. Update Continuous Foley Voices (Engine, Tire Drift Screech, Siren, Helicopter, Surf)
    const engLvl = clamp(continuous.engine || 0, 0, 1);
    const engPitch = continuous.enginePitch || 1.0;
    const turbo = Boolean(continuous.turbo);
    if (engLvl > 0.01) {
      const f1 = 56 * engPitch * (turbo ? 1.24 : 1.0);
      this.engineOsc1.frequency.setTargetAtTime(f1, now, 0.04);
      this.engineOsc2.frequency.setTargetAtTime(f1 * (turbo ? 3.01 : 2.02), now, 0.04);
      this.engineFilter.frequency.setTargetAtTime(240 + engPitch * 520 + (turbo ? 480 : 0), now, 0.05);
      this.engineGain.gain.setTargetAtTime(engLvl * 0.16, now, 0.04);
    } else {
      this.engineGain.gain.setTargetAtTime(0.0, now, 0.06);
    }

    const drift = clamp(continuous.drift || 0, 0, 1);
    this.screechGain.gain.setTargetAtTime(drift * 0.16, now, 0.03);
    this.screechFilter.frequency.setTargetAtTime(1180 + drift * 520, now, 0.04);

    const siren = clamp(continuous.siren || 0, 0, 1);
    if (siren > 0.01) {
      this.sirenPhase += dt * 1.72;
      const hi = Math.sin(this.sirenPhase * Math.PI * 2) > 0;
      const doppler = continuous.sirenDoppler || 1.0;
      this.sirenOsc.frequency.setTargetAtTime((hi ? 790 : 592) * doppler, now, 0.02);
      this.sirenGain.gain.setTargetAtTime(siren * 0.11, now, 0.05);
    } else {
      this.sirenGain.gain.setTargetAtTime(0.0, now, 0.08);
    }

    const rotor = clamp(continuous.rotor || 0, 0, 1);
    if (rotor > 0.01) {
      const thump = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(trailerTime * Math.PI * 2 * 10.5), 2.0);
      this.rotorGain.gain.setTargetAtTime(rotor * 0.22 * thump, now, 0.015);
    } else {
      this.rotorGain.gain.setTargetAtTime(0.0, now, 0.06);
    }

    const surf = clamp(continuous.surf || 0, 0, 1);
    if (surf > 0.01) {
      this.surfFilter.frequency.setTargetAtTime(260 + Math.sin(trailerTime * 0.85) * 110, now, 0.1);
      this.surfGain.gain.setTargetAtTime(surf * 0.12, now, 0.15);
    } else {
      this.surfGain.gain.setTargetAtTime(0.0, now, 0.18);
    }

    // 2. Step the 16th-Note Master Music Sequencer (synced directly to trailerTime!)
    const curStep = Math.floor(trailerTime / STEP_SEC);
    if (curStep > this.lastStepIdx) {
      // Catch up at most 2 steps so seeking never blasts 50 simultaneous notes
      const startStep = Math.max(curStep - 1, this.lastStepIdx + 1);
      for (let s = startStep; s <= curStep; s++) {
        this._triggerMusicStep(s, now);
      }
      this.lastStepIdx = curStep;
    }
  }

  _triggerMusicStep(stepIdx, when) {
    const bar = Math.floor(stepIdx / 16);        // 0..32 (each bar = 2.0s)
    const stepInBar = stepIdx % 16;              // 0..15 (16th notes)
    const beatInBar = Math.floor(stepInBar / 4); // 0..3

    // 4-bar Mediterranean Riviera Crime progression: Am9 -> Fmaj7 -> Dm9 -> E7
    const chordProg = [
      { root: 45, bass: 33, notes: [57, 60, 64, 67, 71] }, // Am9
      { root: 41, bass: 29, notes: [53, 57, 60, 64, 69] }, // Fmaj7
      { root: 38, bass: 26, notes: [50, 53, 57, 60, 64] }, // Dm9
      { root: 40, bass: 28, notes: [52, 56, 59, 62, 68] }, // E7 (Spanish Phrygian tension!)
    ];
    const chord = chordProg[bar % 4];

    // =========================================================================
    // ACT I (Bars 0..7, 0.0s–16.0s): Sunlit Mediterranean Arpeggio + Swell Build
    // =========================================================================
    if (bar < 8) {
      // Lush atmospheric Riviera pad on downbeat of each bar
      if (stepInBar === 0) {
        this._playPad(chord.notes.slice(0, 4), 2.05, bar < 4 ? 0.06 : 0.085, when);
        this._playSubNote(midiToHz(chord.bass), 1.9, bar < 4 ? 0.14 : 0.18, when);
      }

      // Warm nylon-plucked Mediterranean guitar arpeggio (8th notes)
      if (stepInBar % 2 === 0 && !(bar === 7 && stepInBar >= 14)) {
        const arpOrder = [0, 2, 3, 4, 2, 3, 1, 2];
        const note = chord.notes[arpOrder[(stepInBar / 2) % arpOrder.length]];
        const vel = stepInBar === 0 ? 0.17 : 0.115;
        this._playRivieraPluck(midiToHz(note), 0.55, vel, when);
      }

      // Bars 4..6 (8–14s): Soft pulsing heartbeat kick + subtle rim click
      if (bar >= 4 && bar < 7) {
        if (stepInBar === 0 || stepInBar === 8) this._playKick(0.24, when, false);
        if (stepInBar === 4 || stepInBar === 12) this._playRimClick(0.11, when);
        if (stepInBar % 2 === 0) this._playHat(0.035, false, when);
      }

      // Bar 7 (14–16s): Epic pre-drop snare roll + cinema riser into Bar 8 (16.0s)!
      if (bar === 7) {
        if (stepInBar === 0) this.playRiser(1.9, 0.34, when);
        if (stepInBar < 14) {
          const build = stepInBar / 14;
          if (stepInBar < 8 && stepInBar % 2 === 0) {
            this._playSnare(0.14 + build * 0.22, when, false);
          } else if (stepInBar >= 8) {
            this._playSnare(0.20 + build * 0.26, when, true);
          }
        }
        // Step 14-15 (15.75s–16.0s): dramatic 0.25s breath right before the DROP!
      }
      return;
    }

    // =========================================================================
    // ACT II (Bars 8..16, 16.0s–34.0s): Night Chase Synthwave Crime Groove!
    // =========================================================================
    if (bar >= 8 && bar < 17) {
      // Massive Cinema Brass BRAAAM on Bar 8 (16s), Bar 12 (24s - Title Card!), Bar 13 (26s - Roadblock!)
      if (stepInBar === 0 && (bar === 8 || bar === 12 || bar === 13 || bar === 15)) {
        this._playCinemaBrass(midiToHz(chord.bass), 1.6, bar === 8 ? 0.28 : 0.22, when);
      }

      // Pumping 8th-note Riviera Synthwave Octave Bass!
      if (stepInBar % 2 === 0) {
        const oct = (stepInBar % 4 === 2) ? 12 : 0;
        const bassMidi = chord.bass + oct;
        this._playSynthBass(midiToHz(bassMidi), 0.22, 0.22, when);
      }

      // Punchy Kick & Huge Gated Cinema Snare (with brief dramatic silence at slow-mo explosion 27.5s!)
      const inRoadblockSlowMo = (bar === 13 && stepInBar >= 12) || (bar === 14 && stepInBar < 6);
      if (!inRoadblockSlowMo) {
        if (stepInBar === 0 || stepInBar === 8 || (bar >= 14 && (stepInBar === 4 || stepInBar === 12))) {
          this._playKick(0.42, when, true);
        }
        if (stepInBar === 4 || stepInBar === 12) {
          this._playSnare(0.32, when, true);
        }
        if (stepInBar % 2 === 0) {
          const open = stepInBar === 2 || stepInBar === 10;
          this._playHat(open ? 0.08 : 0.055, open, when);
        }
      } else if (bar === 13 && stepInBar === 12) {
        // Huge sub-drop boom right on roadblock explosion (27.5s!)
        this._playSubDrop(0.48, when);
      }

      // Iconic Minor-Key Crime Lead Motif (Bars 9..11 & 15..16)
      if ((bar >= 9 && bar <= 11) || bar >= 15) {
        const motif = [69, null, 72, null, 76, null, 74, 72, 71, null, 69, null, 64, null, 67, null];
        const mNote = motif[stepInBar];
        if (mNote !== null) {
          const transpose = (bar % 4 === 1) ? -4 : (bar % 4 === 2) ? -2 : (bar % 4 === 3) ? -1 : 0;
          this._playLeadSynth(midiToHz(mNote + transpose), 0.24, 0.11, when);
        }
      }
      return;
    }

    // =========================================================================
    // ACT III (Bars 17..26, 34.0s–54.0s): Free Mode Energy, Slow-Mo Leap & Climax!
    // =========================================================================
    if (bar >= 17 && bar < 27) {
      // Bar 17 (34–36s): Free Mode Pivot Title Card — crisp riser + tom fill!
      if (bar === 17) {
        if (stepInBar === 0) {
          this._playSubDrop(0.36, when);
          this._playPad([57, 64, 69, 76], 2.0, 0.10, when);
        }
        if (stepInBar === 8) this.playRiser(1.0, 0.26, when);
        if (stepInBar === 12 || stepInBar === 14) this._playSnare(0.28, when, true);
        return;
      }

      // Slow-Mo Mega Canal Jump Apex (41.75s–43.625s -> Bar 20 steps 14..15 & Bar 21 steps 0..13)
      const inJumpSlowMo = (bar === 20 && stepInBar >= 14) || (bar === 21 && stepInBar < 13);
      if (inJumpSlowMo) {
        if (bar === 20 && stepInBar === 14) {
          // Ethereal floating apex chord + deep cinematic sub boom!
          this._playSubDrop(0.46, when);
          this._playPad([60, 64, 69, 76, 81], 2.3, 0.14, when);
        }
        if (stepInBar % 4 === 0) {
          this._playRivieraPluck(midiToHz(chord.notes[stepInBar / 4]), 0.85, 0.13, when);
        }
        if (bar === 21 && stepInBar === 8) {
          this.playRiser(0.75, 0.30, when);
        }
        return;
      }

      // Landing Impact Re-entry on Bar 21 step 14 (43.75s)!
      if (bar === 21 && stepInBar === 14) {
        this._playKick(0.50, when, true);
        this._playSnare(0.38, when, true);
        this._playCinemaBrass(midiToHz(33), 1.4, 0.30, when);
      }

      // Driving High-Energy Groove (Bars 18..26 — escalates in Bars 24..26 Climax!)
      const isClimax = bar >= 24;
      if (stepInBar === 0 && (bar === 18 || bar === 22 || bar === 24 || bar === 25 || bar === 26)) {
        this._playCinemaBrass(midiToHz(chord.bass), 1.4, isClimax ? 0.30 : 0.22, when);
      }

      // Fast 8th-note driving synth bass
      if (stepInBar % 2 === 0) {
        const oct = (stepInBar % 4 === 2) ? 12 : 0;
        this._playSynthBass(midiToHz(chord.bass + oct), 0.20, isClimax ? 0.25 : 0.21, when);
      }

      // 4-on-the-floor kick during Free Mode & Climax!
      if (stepInBar % 4 === 0) {
        this._playKick(isClimax ? 0.48 : 0.40, when, true);
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this._playSnare(isClimax ? 0.38 : 0.30, when, true);
      }
      // 16th-note frantic hi-hats during climax!
      if (isClimax || stepInBar % 2 === 0) {
        const accent = stepInBar % 4 === 2;
        this._playHat(accent ? 0.085 : 0.045, accent && isClimax, when);
      }

      // Rapid Showcase Accent Stabs on every 2 beats during Bar 18-19 (Vehicle montage cuts!)
      if ((bar === 18 || bar === 19) && stepInBar % 8 === 0) {
        this._playRivieraPluck(midiToHz(chord.notes[3] + 12), 0.45, 0.16, when);
      }

      // Soaring Heroic Octave Lead Melody (Bars 22..26!)
      if (bar >= 22) {
        const heroMelody = [
          [76, null, 79, null, 81, null, 79, 76, 74, null, 72, null, 76, null, null, null],
          [77, null, 81, null, 84, null, 81, 79, 76, null, 74, null, 72, null, null, null],
          [74, null, 77, null, 81, null, 79, 77, 76, null, 74, null, 72, null, 71, null],
          [76, null, 79, null, 83, null, 81, 79, 81, null, 83, null, 84, null, 88, null],
        ];
        const line = heroMelody[(bar - 22) % heroMelody.length];
        const n = line[stepInBar];
        if (n !== null) {
          this._playLeadSynth(midiToHz(n), 0.32, isClimax ? 0.15 : 0.11, when);
        }
      }

      // Massive Finale Snare Crescendo at end of Bar 26 (52.75–54.0s)!
      if (bar === 26 && stepInBar >= 8) {
        this._playSnare(0.24 + ((stepInBar - 8) / 8) * 0.22, when, true);
        if (stepInBar === 8) this.playRiser(1.0, 0.36, when);
      }
      return;
    }

    // =========================================================================
    // ACT IV (Bars 27..32, 54.0s–66.0s): Breath Boom -> Grand Solmara Logo Sting!
    // =========================================================================
    if (bar === 27 && stepInBar === 0) {
      // 54.0s: Giant trailer silence boom ("DRIVE. DRIFT. DEFY.")
      this._playSubDrop(0.55, when);
      this._playSnare(0.32, when, true);
    }

    if (bar === 28 && stepInBar === 0) {
      // 56.0s: GRAND SOLMARA LOGO REVEAL HEROIC CHORD! (A major / Riviera Sun add9 triumph!)
      this._playSubDrop(0.48, when);
      this._playCinemaBrass(midiToHz(33), 4.6, 0.32, when);
      this._playCinemaBrass(midiToHz(45), 4.6, 0.20, when);
      this._playPad([57, 61, 64, 68, 71, 76], 7.8, 0.14, when);
    }

    // Shimmering Mediterranean guitar resolution over the final logo card (56.5s – 63.0s)
    if (bar >= 28 && bar <= 31 && stepInBar % 4 === 0) {
      const endNotes = [64, 68, 71, 76, 81, 76, 71, 69, 64, 61, 57, 64, 69, null, null, null];
      const idx = (bar - 28) * 4 + beatInBar;
      const n = endNotes[idx];
      if (n) {
        const fade = clamp(1 - (idx / 13) * 0.65, 0.2, 1.0);
        this._playRivieraPluck(midiToHz(n), 1.4, 0.14 * fade, when);
      }
    }
  }

  // ---- Synthesized Instrument Voices ----

  _playRivieraPluck(hz, dur, vol, when) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, when);

    const over = ctx.createOscillator();
    over.type = 'sawtooth';
    over.frequency.setValueAtTime(hz * 2.0, when);

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(Math.min(4800, hz * 7), when);
    flt.frequency.exponentialRampToValueAtTime(Math.max(260, hz * 1.4), when + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, when + dur);

    const og = ctx.createGain();
    og.gain.value = 0.24;

    osc.connect(flt);
    over.connect(og);
    og.connect(flt);
    flt.connect(g);
    g.connect(this.musicBus);
    g.connect(this.reverbSend);

    osc.start(when);
    over.start(when);
    osc.stop(when + dur + 0.05);
    over.stop(when + dur + 0.05);
  }

  _playPad(midiList, dur, vol, when) {
    const ctx = this.ctx;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(950, when);
    flt.frequency.linearRampToValueAtTime(1650, when + dur * 0.5);
    flt.frequency.linearRampToValueAtTime(700, when + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(vol, when + Math.min(0.45, dur * 0.25));
    g.gain.setValueAtTime(vol * 0.9, when + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0008, when + dur + 0.3);

    flt.connect(g);
    g.connect(this.musicBus);
    g.connect(this.reverbSend);

    for (let i = 0; i < midiList.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(midiToHz(midiList[i]), when);
      osc.detune.setValueAtTime((i - 1.5) * 6, when);
      osc.connect(flt);
      osc.start(when);
      osc.stop(when + dur + 0.35);
    }
  }

  _playSubNote(hz, dur, vol, when) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz, when);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  _playSynthBass(hz, dur, vol, when) {
    const ctx = this.ctx;
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(hz, when);
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.setValueAtTime(hz * 0.5, when);
    o2.detune.value = -5;

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 3.2;
    flt.frequency.setValueAtTime(880, when);
    flt.frequency.exponentialRampToValueAtTime(140, when + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);

    const g2 = ctx.createGain();
    g2.gain.value = 0.45;
    o1.connect(flt);
    o2.connect(g2);
    g2.connect(flt);
    flt.connect(g);
    g.connect(this.musicBus);

    o1.start(when);
    o2.start(when);
    o1.stop(when + dur + 0.03);
    o2.stop(when + dur + 0.03);
  }

  _playLeadSynth(hz, dur, vol, when) {
    const ctx = this.ctx;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(3400, when);
    flt.frequency.exponentialRampToValueAtTime(1100, when + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur + 0.08);

    flt.connect(g);
    g.connect(this.musicBus);
    g.connect(this.reverbSend);

    for (const det of [-8, 8]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(hz, when);
      o.detune.value = det;
      o.connect(flt);
      o.start(when);
      o.stop(when + dur + 0.12);
    }
  }

  _playCinemaBrass(hz, dur, vol, when) {
    const ctx = this.ctx;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 1.8;
    flt.frequency.setValueAtTime(160, when);
    flt.frequency.exponentialRampToValueAtTime(1550, when + 0.14);
    flt.frequency.exponentialRampToValueAtTime(340, when + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.055);
    g.gain.setValueAtTime(vol * 0.82, when + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0008, when + dur + 0.18);

    flt.connect(g);
    g.connect(this.musicBus);
    g.connect(this.reverbSend);

    const ratios = [1.0, 1.005, 1.995, 2.005];
    for (const r of ratios) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(hz * r, when);
      o.connect(flt);
      o.start(when);
      o.stop(when + dur + 0.22);
    }
  }

  _playKick(vol, when, heavy = true) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 155 : 118, when);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 38 : 48, when + 0.13);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + (heavy ? 0.30 : 0.18));

    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(when);
    osc.stop(when + 0.34);
  }

  _playSnare(vol, when, gatedReverb = true) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1750, when);
    flt.Q.value = 0.85;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + (gatedReverb ? 0.21 : 0.12));

    src.connect(flt);
    flt.connect(g);
    g.connect(this.musicBus);
    if (gatedReverb) g.connect(this.reverbSend);
    src.start(when);
    src.stop(when + 0.24);

    // Snare body snap
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(215, when);
    body.frequency.exponentialRampToValueAtTime(110, when + 0.08);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(vol * 0.65, when);
    bg.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
    body.connect(bg);
    bg.connect(this.musicBus);
    body.start(when);
    body.stop(when + 0.11);
  }

  _playRimClick(vol, when) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(840, when);
    o.frequency.exponentialRampToValueAtTime(340, when + 0.025);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.032);
    o.connect(g);
    g.connect(this.musicBus);
    g.connect(this.reverbSend);
    o.start(when);
    o.stop(when + 0.04);
  }

  _playHat(vol, open = false, when) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.setValueAtTime(7400, when);
    const dur = open ? 0.14 : 0.045;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.musicBus);
    src.start(when);
    src.stop(when + dur + 0.02);
  }

  _playSubDrop(vol = 0.5, when = null) {
    if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
    const t0 = when ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(102, t0);
    osc.frequency.exponentialRampToValueAtTime(24, t0 + 1.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.45);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(t0);
    osc.stop(t0 + 1.5);
  }

  // ---- One-Shot Trailer Foley & Transition SFX ----

  playRiser(dur = 1.2, vol = 0.28, when = null) {
    if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
    const t0 = when ?? this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 3.2;
    flt.frequency.setValueAtTime(190, t0);
    flt.frequency.exponentialRampToValueAtTime(2900, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.92);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxBus);
    g.connect(this.reverbSend);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  playWhoosh(vol = 0.24, dur = 0.34) {
    if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 2.0;
    flt.frequency.setValueAtTime(240, t0);
    flt.frequency.exponentialRampToValueAtTime(1600, t0 + dur * 0.45);
    flt.frequency.exponentialRampToValueAtTime(180, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  playCarDoor() {
    if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(155, t0);
    o.frequency.exponentialRampToValueAtTime(42, t0 + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.30, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(t0);
    o.stop(t0 + 0.13);
  }

  playEngineRev(dur = 0.85) {
    if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(52, t0);
    o.frequency.exponentialRampToValueAtTime(185, t0 + dur * 0.45);
    o.frequency.exponentialRampToValueAtTime(92, t0 + dur);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 3.0;
    flt.frequency.setValueAtTime(240, t0);
    flt.frequency.exponentialRampToValueAtTime(1250, t0 + dur * 0.45);
    flt.frequency.exponentialRampToValueAtTime(360, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.26, t0 + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(flt);
    flt.connect(g);
    g.connect(this.sfxBus);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  playCrashExplosion(big = true) {
    if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(big ? 1150 : 760, t0);
    flt.frequency.exponentialRampToValueAtTime(85, t0 + (big ? 1.25 : 0.55));
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(big ? 0.62 : 0.36, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + (big ? 1.35 : 0.6));
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxBus);
    g.connect(this.reverbSend);
    src.start(t0);
    src.stop(t0 + (big ? 1.4 : 0.65));

    this._playSubDrop(big ? 0.52 : 0.32, t0);
  }

  playGunBurst(count = 4, spacing = 0.095) {
    if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
    const base = this.ctx.currentTime;
    for (let i = 0; i < count; i++) {
      const t0 = base + i * spacing;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1420, t0);
      flt.Q.value = 0.9;
      const g = ctxGain(this.ctx, 0.22, t0, 0.075);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.reverbSend);
      src.start(t0);
      src.stop(t0 + 0.09);
    }
  }

  playCutHit(vol = 0.26) {
    if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
    const t0 = this.ctx.currentTime;
    // Tight punchy cinema cut thump + high air transient
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(132, t0);
    o.frequency.exponentialRampToValueAtTime(36, t0 + 0.16);
    const og = ctxGain(this.ctx, vol * 1.1, t0, 0.20);
    o.connect(og);
    og.connect(this.sfxBus);
    o.start(t0);
    o.stop(t0 + 0.22);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(980, t0);
    flt.Q.value = 1.4;
    const ng = ctxGain(this.ctx, vol * 0.55, t0, 0.12);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.sfxBus);
    ng.connect(this.reverbSend);
    src.start(t0);
    src.stop(t0 + 0.14);
  }

  playToyChime(kind = 'ramp') {
    if (!this.ctx || !this.enabled || this.ctx.state === 'suspended') return;
    const t0 = this.ctx.currentTime;
    const seq = kind === 'hop' ? [120, 440] : kind === 'paint' ? [523.25, 659.25, 783.99, 1046.5] : [310, 465, 680];
    seq.forEach((hz, idx) => {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(hz, t0 + idx * 0.048);
      if (kind === 'hop' && idx === 0) o.frequency.exponentialRampToValueAtTime(420, t0 + 0.16);
      const g = ctxGain(this.ctx, 0.22, t0 + idx * 0.048, 0.22);
      o.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.reverbSend);
      o.start(t0 + idx * 0.048);
      o.stop(t0 + idx * 0.048 + 0.25);
    });
  }
}

function ctxGain(ctx, peak, start, dur) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  return g;
}
