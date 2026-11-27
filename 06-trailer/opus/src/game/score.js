// Stage 6: the trailer soundtrack, composed in code and synthesised sample by
// sample into one stereo buffer (oscillators, filters, envelopes, a small
// reverb and a soft limiter written in plain JS). Music and every sound effect
// sit on the trailer's timeline, so picture and sound are locked and identical
// on every playback. 120 BPM: one beat = 0.5 s, one bar = 2 s.
export const BPM = 120, BEAT = 60 / BPM, BAR = BEAT * 4;
export const LENGTH = 78;
const SR = 44100;

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const CH = { Dm: [50, 53, 57, 62], Bb: [46, 50, 53, 58], F: [41, 48, 53, 57], C: [48, 52, 55, 60], Gm: [43, 50, 55, 58] };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export async function renderScore(ctx) {
  const N = Math.ceil(SR * LENGTH);
  const ML = new Float32Array(N), MR = new Float32Array(N);   // music
  const FL = new Float32Array(N), FR = new Float32Array(N);   // effects
  const SEND = new Float32Array(N);                           // reverb send (mono)
  const R = rng(4242);
  const jobs = [];
  // ---------------------------------------------------------- voices --
  // one voice: oscillator or noise -> optional 2-pole filter -> envelope -> bus
  function voice(o) {
    const s0 = Math.max(0, Math.floor(o.t * SR)), len = Math.floor((o.a + o.dur + 0.02) * SR), s1 = Math.min(N, s0 + len);
    const L = o.fx ? FL : ML, Rr = o.fx ? FR : MR;
    const pan = o.pan || 0, gl = Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2, gr = Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2;
    const send = o.send ?? (o.fx ? 0.2 : 0.25);
    const aS = Math.max(1, o.a * SR), dS = Math.max(1, o.dur * SR), peak = o.g, kDec = Math.log(0.0001 / Math.max(1e-4, peak)) / dS;
    let ph = 0, lp1 = 0, lp2 = 0, bp = 0;
    const f0 = o.f || 0, f1 = o.f1 || f0, fT = (o.fT || (o.a + o.dur)) * SR;
    const c0 = o.cut || 0, c1 = o.cut1 || c0, q = o.q || 0.8, ftype = o.ftype || 'lp';
    const det = o.detune ? Math.pow(2, o.detune / 1200) : 1;
    let F = 0; const damp = Math.min(1.9, 1 / q);
    for (let i = s0; i < s1; i++) {
      const x = i - s0;
      // envelope: linear attack, exponential decay (like the WebAudio ramps)
      const env = x < aS ? peak * x / aS : peak * Math.exp(kDec * (x - aS));
      if (env < 1e-5 && x > aS) break;
      let v;
      if (o.noise) v = NZ[(i * 7 + o.nOff) % NZ.length];
      else {
        const fr = (fT > 0 && x < fT ? f0 * Math.pow(f1 / f0, x / fT) : f1) * det;
        ph += fr / SR; ph -= Math.floor(ph);
        v = o.type === 'sine' ? Math.sin(ph * 6.2831853) : o.type === 'saw' ? 2 * ph - 1 : o.type === 'square' ? (ph < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(ph - 0.5);
      }
      if (c0) {
        if ((x & 15) === 0) {
          const fc = x < (o.a + o.dur) * SR ? c0 * Math.pow(c1 / c0, Math.min(1, x / ((o.a + o.dur) * SR))) : c1;
          F = 2 * Math.sin(Math.PI * Math.min(fc, SR * 0.12) / SR);
        }
        // Chamberlin state-variable filter
        lp2 += F * bp; const hp = v - lp2 - damp * bp; bp += F * hp; lp1 = lp2;
        v = ftype === 'lp' ? lp2 : ftype === 'hp' ? hp : bp;
      }
      const s = v * env;
      L[i] += s * gl; Rr[i] += s * gr; SEND[i] += s * send;
    }
    void lp1;
  }
  const NZ = new Float32Array(SR * 2); for (let i = 0; i < NZ.length; i++) NZ[i] = R() * 2 - 1;
  const osc = (type, f, t, dur, g, fx = false, a = 0.005, o = {}) => jobs.push({ type, f, t, dur, g, fx, a, ...o });
  const noise = (t, dur, g, fx = false, ftype = 'lp', cut = 1000, o = {}) => jobs.push({ noise: true, t, dur, g, fx, a: o.a || 0.003, ftype, cut, cut1: o.f1 || cut, q: o.q || 0.8, pan: o.pan, nOff: (R() * 80000) | 0, send: o.send });

  // ------------------------------------------------------------ drums --
  const kick = (t, g = 0.9) => { osc('sine', 150, t, 0.42, g, false, 0.002, { f1: 42, fT: 0.12, send: 0.05 }); noise(t, 0.02, g * 0.25, false, 'hp', 3000, { send: 0 }); };
  const snare = (t, g = 0.5) => { noise(t, 0.2, g, false, 'bp', 1900, { q: 0.6 }); osc('triangle', 190, t, 0.12, g * 0.6, false, 0.002, { f1: 140 }); };
  const clap = (t, g = 0.4) => { for (let k = 0; k < 3; k++) noise(t + k * 0.011, 0.09, g, false, 'bp', 1300, { q: 1.2 }); };
  const hat = (t, g = 0.12, open = false) => noise(t, open ? 0.22 : 0.035, g, false, 'hp', 8000, { pan: 0.25, send: 0.05 });
  const tom = (t, f, g = 0.6) => osc('sine', f, t, 0.35, g, false, 0.002, { f1: f * 0.6 });
  const bigHit = (t, g = 1) => { osc('sine', 70, t, 2.2, g, true, 0.003, { f1: 28, fT: 1.2 }); noise(t, 1.4, g * 0.5, true, 'lp', 2600, { f1: 140 }); noise(t, 0.05, g * 0.45, true, 'hp', 2000); };
  const braam = (t, root = 38, dur = 3.5, g = 0.32) => {
    for (const n of [root, root + 12, root + 19]) for (const d of [-14, 0, 13]) osc('saw', NOTE(n), t, dur, g / 3, false, 0.04, { detune: d, cut: 260, cut1: 220, q: 1.2, pan: d / 30, braam: true });
  };
  const riser = (t, dur, g = 0.35) => { noise(t, dur, g, true, 'bp', 300, { f1: 7000, q: 2.5, a: dur * 0.9 }); osc('saw', 110, t, dur, g * 0.2, true, dur * 0.9, { f1: 880, cut: 2000 }); };
  const whoosh = (t, dur = 0.7, g = 0.4, p = 0) => noise(t, dur, g, true, 'bp', 500, { f1: 3500, q: 1.4, a: dur * 0.45, pan: p });
  const swell = (t, dur, g = 0.3) => noise(t, dur, g, true, 'lp', 300, { f1: 5000, a: dur * 0.95 });

  // ------------------------------------------------------------ tonal --
  const pad = (t, chord, dur, g = 0.07, bright = 1400) => { for (const n of chord) for (const d of [-9, 8]) osc('saw', NOTE(n), t, dur, g, false, 0.6, { detune: d, cut: bright, cut1: bright * 0.7, pan: d < 0 ? -0.4 : 0.4, send: 0.35 }); };
  const pluck = (t, n, g = 0.1, p = 0) => { osc('triangle', NOTE(n), t, 0.35, g, false, 0.003, { pan: p, send: 0.35 }); osc('sine', NOTE(n + 12), t, 0.2, g * 0.35, false, 0.002, { pan: -p }); };
  const bass = (t, n, dur, g = 0.22, grit = false) => { osc('saw', NOTE(n), t, dur, g, false, 0.006, { cut: grit ? 900 : 420, cut1: 140, q: grit ? 3 : 1.4, send: 0.03 }); osc('sine', NOTE(n - 12), t, dur, g * 0.8, false, 0.006, { send: 0 }); };
  const stab = (t, chord, g = 0.05) => { for (const n of chord) osc('saw', NOTE(n + 12), t, 0.12, g * 1.6, false, 0.003, { cut: 3200, cut1: 600, pan: (n % 3 - 1) * 0.4 }); };
  const bell = (t, n, g = 0.08) => { osc('sine', NOTE(n), t, 1.6, g, false, 0.003, { send: 0.5 }); osc('sine', NOTE(n) * 2.76, t, 0.6, g * 0.3, false, 0.002, { send: 0.5 }); };

  const prog = ['Dm', 'Bb', 'F', 'C'];
  const chordAt = (bar) => CH[prog[bar % 4]];
  const arpNotes = (c) => [c[0] + 12, c[1] + 12, c[2] + 12, c[3] + 12, c[2] + 12, c[1] + 12, c[3] + 12, c[2] + 24];

  // ===== ACT 1 (0-16 s): the long evening — pad, bells, a soft pulse
  for (let bar = 0; bar < 8; bar++) {
    const t = bar * BAR, c = chordAt(bar);
    pad(t, c, BAR + 0.4, 0.05 + bar * 0.004, 900 + bar * 120);
    if (bar % 2 === 0) bell(t, c[3] + 12, 0.07);
    if (bar >= 2) for (let k = 0; k < 8; k++) pluck(t + k * BEAT / 2, arpNotes(c)[k], 0.035 + bar * 0.004, k % 2 ? 0.3 : -0.3);
    if (bar >= 4) bass(t, c[0] - 12, BAR * 0.95, 0.12);
    if (bar >= 6) for (let b = 0; b < 4; b++) hat(t + b * BEAT + BEAT / 2, 0.06);
  }
  for (const t of [0.02, 4, 8, 12]) osc('sine', 55, t, 1.8, 0.35, true, 0.01, { f1: 40 });
  swell(13.2, 2.8, 0.25);

  // ===== ACT 2 (16-30 s): on the road
  for (let bar = 8; bar < 15; bar++) {
    const t = bar * BAR, c = chordAt(bar);
    pad(t, c, BAR + 0.3, 0.045, 1600);
    for (let b = 0; b < 4; b++) {
      kick(t + b * BEAT, 0.8);
      if (b % 2 === 1) snare(t + b * BEAT, 0.42);
      hat(t + b * BEAT + BEAT / 2, 0.1);
      for (let e = 0; e < 2; e++) bass(t + b * BEAT + e * BEAT / 2, c[0] - 12, BEAT / 2 * 0.85, 0.16);
    }
    for (let k = 0; k < 16; k++) pluck(t + k * BEAT / 4, arpNotes(c)[k % 8] + (bar >= 12 ? 12 : 0), 0.045, k % 2 ? 0.4 : -0.4);
  }
  whoosh(15.55, 0.5, 0.35); whoosh(19.6, 0.45, 0.3); whoosh(23.6, 0.45, 0.3); whoosh(27.6, 0.45, 0.35);
  riser(29.9, 1.85, 0.45);
  for (let k = 0; k < 10; k++) snare(30 + (1 - Math.pow(1 - k / 10, 1.6)) * 1.2, 0.15 + k * 0.03);

  // ===== ACT 3 (32-44 s): the chase
  braam(32, 38, 3.8, 0.42); bigHit(32, 1);
  for (let bar = 16; bar < 22; bar++) {
    const t = bar * BAR, c = chordAt(bar);
    if (bar > 16) pad(t, c, BAR, 0.04, 1800);
    kick(t, 1); kick(t + BEAT * 1.5, 0.7); snare(t + BEAT * 2, 0.75); kick(t + BEAT * 2.75, 0.6);
    for (let k = 0; k < 8; k++) hat(t + k * BEAT / 2, k % 2 ? 0.09 : 0.14, k === 7);
    for (let k = 0; k < 16; k++) if (k % 4 !== 3) stab(t + k * BEAT / 4, c, k % 4 === 0 ? 0.045 : 0.025);
    for (let e = 0; e < 8; e++) bass(t + e * BEAT / 2, c[0] - 12, BEAT / 2 * 0.9, 0.2, true);
    if (bar === 18) braam(t, 34, 2.5, 0.3);
  }
  riser(42.2, 1.8, 0.3);

  // ===== slow motion (44-48 s)
  for (let k = 0; k < 4; k++) { osc('sine', 60, 44 + k, 0.5, 0.7, true, 0.005, { f1: 35 }); osc('sine', 60, 44.28 + k, 0.4, 0.4, true, 0.005, { f1: 35 }); }
  pad(44, CH.Gm, 4, 0.06, 700);
  osc('sine', NOTE(74), 44.1, 3.6, 0.05, true, 1.2, { send: 0.6 });
  whoosh(44.05, 1.6, 0.4);

  // ===== ACT 4 (48-60 s): free mode
  bigHit(48, 0.9);
  const prog2 = ['F', 'C', 'Dm', 'Bb'];
  for (let bar = 24; bar < 30; bar++) {
    const t = bar * BAR, c = CH[prog2[bar % 4]];
    pad(t, c, BAR, 0.035, 2400);
    for (let b = 0; b < 4; b++) { kick(t + b * BEAT, 0.75); if (b % 2) clap(t + b * BEAT, 0.42); hat(t + b * BEAT + BEAT / 2, 0.12, b === 3); hat(t + b * BEAT + BEAT * 0.25, 0.05); hat(t + b * BEAT + BEAT * 0.75, 0.05); }
    const bl = [0, 0, 12, 0, 7, 0, 12, 10];
    for (let e = 0; e < 8; e++) bass(t + e * BEAT / 2, c[0] - 12 + bl[e], BEAT / 2 * 0.7, 0.17, true);
    for (let k = 0; k < 16; k++) pluck(t + k * BEAT / 4, arpNotes(c)[(k * 3) % 8] + 12, 0.04, k % 2 ? 0.5 : -0.5);
  }

  // ===== FINALE (60-66 s)
  const fin = ['Bb', 'C', 'Dm'];
  for (let i = 0; i < 3; i++) {
    const t = 60 + i * BAR, c = CH[fin[i]];
    pad(t, c, BAR + 0.3, 0.06, 2200); pad(t, c.map(n => n + 12), BAR + 0.3, 0.025, 3000);
    for (let b = 0; b < 4; b++) { kick(t + b * BEAT, 0.8); if (b % 2) snare(t + b * BEAT, 0.5); for (let e = 0; e < 2; e++) bass(t + b * BEAT + e * BEAT / 2, c[0] - 12, BEAT / 2 * 0.9, 0.18); }
    for (let k = 0; k < 8; k++) pluck(t + k * BEAT / 2, arpNotes(c)[k] + 12, 0.05);
  }
  for (let k = 0; k < 16; k++) tom(64 + k * 0.125, 90 + k * 9, 0.25 + k * 0.03);
  riser(64, 1.95, 0.5);
  // ===== LOGO (66 s)
  bigHit(66, 1.1); braam(66, 38, 6.5, 0.4);
  pad(66.05, CH.Dm, 7.5, 0.06, 1800); pad(66.05, CH.Dm.map(n => n + 12), 7.5, 0.03, 2600);
  bell(66.1, 74, 0.12); bell(68.1, 77, 0.07); bell(70.1, 81, 0.06); bell(72.1, 74, 0.06);

  // ============================================================== SFX ==
  const engine = (t, dur, f0, f1, g = 0.22, p = 0) => { osc('saw', f0, t, dur, g, true, 0.15, { f1, fT: dur, cut: 700, cut1: 1600, q: 2, pan: p }); osc('square', f0 / 2, t, dur, g * 0.5, true, 0.15, { f1: f1 / 2, fT: dur, cut: 300, pan: p }); };
  const passBy = (t, g = 0.45) => { engine(t - 0.6, 1.2, 140, 70, g * 0.5); noise(t - 0.5, 1.0, g, true, 'bp', 900, { f1: 300, a: 0.5, q: 1.1 }); };
  const squeal = (t, dur, g = 0.12) => { noise(t, dur, g, true, 'bp', 2600, { q: 9, a: 0.15 }); osc('sine', 1150, t, dur, g * 0.25, true, 0.1, { f1: 900 }); };
  const crash = (t, g = 0.8) => { bigHit(t, g * 0.7); noise(t, 0.6, g * 0.7, true, 'hp', 1500, { f1: 500 }); for (const f of [1840, 2390, 3170, 4410]) osc('triangle', f, t, 0.5 + R() * 0.4, g * 0.05, true, 0.001); for (let k = 0; k < 6; k++) noise(t + 0.08 + k * 0.07 + R() * 0.05, 0.08, g * 0.18, true, 'bp', 3000 + R() * 2000, { q: 3 }); };
  const boom = (t, g = 1) => { osc('sine', 55, t, 3, g, true, 0.004, { f1: 22, fT: 2 }); noise(t, 2.6, g * 0.9, true, 'lp', 1800, { f1: 90 }); noise(t, 0.3, g * 0.5, true, 'hp', 1000); };
  const siren = (t0, t1, g = 0.06, p = 0) => { for (let t = t0; t < t1; t += 1) { osc('triangle', 760, t, 0.48, g, true, 0.02, { pan: p }); osc('triangle', 960, t + 0.5, 0.48, g, true, 0.02, { pan: p }); } };
  const heli = (t0, t1, g = 0.18) => { for (let t = t0; t < t1; t += 1 / 14) noise(t, 0.05, g * Math.min(1, (t - t0) / 1.5, (t1 - t) / 1), true, 'lp', 260, { q: 1.5, send: 0.05 }); };
  const pop = (t, g = 0.3) => { osc('sine', 300, t, 0.15, g, true, 0.002, { f1: 1200, fT: 0.08 }); noise(t, 0.12, g * 0.5, true, 'hp', 2500); osc('sine', 80, t, 0.3, g, true, 0.002, { f1: 40 }); };

  passBy(13.4, 0.5); engine(12.2, 2.4, 90, 210, 0.16);
  engine(16, 4, 160, 230, 0.12); engine(20, 1.2, 230, 140, 0.12); squeal(20.6, 2.2, 0.14); engine(21.8, 2.2, 120, 240, 0.14);
  engine(28, 2, 200, 330, 0.18); whoosh(28.05, 1.2, 0.45); noise(28, 0.3, 0.4, true, 'bp', 700, { q: 2 });
  siren(30.6, 44, 0.045, 0.2); siren(32.25, 44, 0.035, -0.3);
  engine(32, 6, 200, 260, 0.14); heli(34, 40.5, 0.2);
  passBy(38.9, 0.6); passBy(39.25, 0.5); passBy(39.55, 0.45);
  crash(41.0, 0.9); boom(42.5, 1);
  engine(44, 0.4, 260, 230, 0.12); crash(48, 0.6); noise(48, 1.2, 0.25, true, 'lp', 600, { f1: 150 });
  engine(50, 1.8, 150, 260, 0.14); crash(51.86, 0.6); for (let k = 0; k < 10; k++) osc('triangle', 600 + R() * 900, 51.9 + k * 0.05, 0.12, 0.05, true, 0.001);
  engine(53, 1.2, 150, 280, 0.15); whoosh(54.1, 1.6, 0.4); bigHit(56.6, 0.45);
  for (let k = 0; k < 8; k++) pop(56 + k * BEAT, 0.28);
  engine(60, 6, 110, 190, 0.11);

  // ---------------------------------------------------------- render --
  let last = performance.now();
  for (let j = 0; j < jobs.length; j++) {
    voice(jobs[j]);
    if (performance.now() - last > 30) { await new Promise(r => setTimeout(r, 0)); last = performance.now(); }
  }
  // braam grit: soft saturation on the music bus is applied in the master below
  // reverb: 4 combs + 2 allpasses per side (Freeverb-style)
  const outL = new Float32Array(N), outR = new Float32Array(N);
  const combs = [1557, 1617, 1491, 1422], combsR = [1580, 1640, 1514, 1445], aps = [556, 441];
  const rev = (delays, out) => {
    for (const D of delays) { const buf = new Float32Array(D); let idx = 0, filt = 0; for (let i = 0; i < N; i++) { const y = buf[idx]; filt = y * 0.75 + filt * 0.25; buf[idx] = SEND[i] * 0.5 + filt * 0.84; out[i] += y * 0.18; idx = idx + 1 === D ? 0 : idx + 1; } }
    for (const D of aps) { const buf = new Float32Array(D); let idx = 0; for (let i = 0; i < N; i++) { const b = buf[idx], x = out[i]; out[i] = -x + b; buf[idx] = x + b * 0.5; idx = idx + 1 === D ? 0 : idx + 1; } }
  };
  rev(combs, outL); await new Promise(r => setTimeout(r, 0)); rev(combsR, outR);
  // music bus automation: slow-motion low-pass (44-48 s) and the hush before the drop
  const musCut = (t) => t < 43.9 ? 0 : t < 44.4 ? 20000 * Math.pow(420 / 20000, (t - 43.9) / 0.5) : t < 47.6 ? 420 : t < 48.05 ? 420 * Math.pow(20000 / 420, (t - 47.6) / 0.45) : 0;
  const musGain = (t) => t < 31.2 ? 1 : t < 31.75 ? 1 - (t - 31.2) / 0.55 : t < 31.98 ? 0 : 1;
  let a1 = 0, a2 = 0, F = 0;
  let env = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    let l = ML[i], r = MR[i];
    const fc = musCut(t);
    if (fc) { if ((i & 31) === 0) F = 1 - Math.exp(-2 * Math.PI * fc / SR); a1 += F * (l - a1); a2 += F * (r - a2); l = a1; r = a2; } else { a1 = l; a2 = r; }
    const mg = musGain(t);
    l = l * mg + FL[i] + outL[i] * (t > 31.2 && t < 31.98 ? 0.3 : 1);
    r = r * mg + FR[i] + outR[i] * (t > 31.2 && t < 31.98 ? 0.3 : 1);
    // gentle compressor + soft clip
    const pk = Math.max(Math.abs(l), Math.abs(r));
    env = pk > env ? env + (pk - env) * 0.02 : env + (pk - env) * 0.0002;
    const gComp = env > 0.6 ? 0.6 / env : 1;
    const master = 0.85 * (t > 74.2 ? Math.max(0, 1 - (t - 74.2) / 3.3) : 1);
    outL[i] = Math.tanh(l * gComp * master * 1.2) * 0.92;
    outR[i] = Math.tanh(r * gComp * master * 1.2) * 0.92;
  }
  const buf = (ctx && ctx.createBuffer) ? ctx.createBuffer(2, N, SR) : new AudioBuffer({ length: N, numberOfChannels: 2, sampleRate: SR });
  buf.copyToChannel(outL, 0); buf.copyToChannel(outR, 1);
  return buf;
}
