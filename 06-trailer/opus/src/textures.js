// Procedural canvas textures. All generated in code, deterministic.
import * as THREE from 'three';
import { RNG } from './rng.js';

let maxAniso = 4;
export function setAnisotropy(a) { maxAniso = Math.min(8, a); }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
function noiseFill(ctx, w, h, base, amp, rng, size = 1) {
  ctx.fillStyle = rgb(...base); ctx.fillRect(0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
    const n = (rng.next() - 0.5) * amp;
    for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) {
      const k = ((y + yy) * w + (x + xx)) * 4;
      d[k] = Math.max(0, Math.min(255, d[k] + n)); d[k + 1] = Math.max(0, Math.min(255, d[k + 1] + n)); d[k + 2] = Math.max(0, Math.min(255, d[k + 2] + n));
    }
  }
  ctx.putImageData(img, 0, 0);
}

const LIT = [[255, 196, 120], [255, 214, 160], [255, 180, 100], [250, 226, 190], [190, 215, 255], [255, 204, 140]];

// Generic 8x8 facade tile, 64px per cell
function facade(seed, drawCell, litFrac, opts = {}) {
  const S = 512, C = 64, rng = new RNG(seed);
  const cm = canvas(S, S), ce = canvas(S, S);
  const m = cm.getContext('2d'), e = ce.getContext('2d');
  noiseFill(m, S, S, opts.wall || [220, 214, 204], opts.wallNoise ?? 14, rng, 2);
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
    const lit = rng.next() < litFrac;
    const lc = rng.pick(LIT), li = rng.range(0.55, 1.0);
    drawCell(m, e, cx * C, cy * C, C, rng, lit, lc.map(v => v * li), cx, cy);
  }
  return { map: tex(cm), emissive: tex(ce) };
}

function glassGrad(m, x, y, w, h, top, bot) {
  const g = m.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, rgb(...top)); g.addColorStop(1, rgb(...bot));
  m.fillStyle = g; m.fillRect(x, y, w, h);
}

export function makeTextures(renderer) {
  setAnisotropy(renderer.capabilities.getMaxAnisotropy());
  const T = {};

  T.office = facade(11, (m, e, x, y, C, rng, lit, lc) => {
    m.fillStyle = 'rgba(0,0,0,0.10)'; m.fillRect(x, y + 52, C, 3);
    m.fillStyle = rgb(70, 68, 66); m.fillRect(x + 8, y + 11, 48, 40);
    const t = rng.range(0.8, 1.2);
    glassGrad(m, x + 10, y + 13, 44, 36, [92 * t, 112 * t, 132 * t], [46, 58, 74]);
    m.fillStyle = 'rgba(255,255,255,0.18)'; m.fillRect(x + 31, y + 13, 2, 36);
    if (lit) { e.fillStyle = rgb(...lc); e.fillRect(x + 10, y + 13, 44, 36); e.fillStyle = '#000'; e.fillRect(x + 31, y + 13, 2, 36);
      if (rng.next() < 0.4) { e.fillStyle = 'rgba(0,0,0,0.7)'; e.fillRect(x + 10, y + 13, 44, rng.range(8, 24)); } }
  }, 0.95, { wall: [214, 206, 192] });

  T.glass = facade(23, (m, e, x, y, C, rng, lit, lc, cx, cy) => {
    const t = 0.85 + 0.3 * Math.sin(cx * 0.7 + cy * 0.3) + rng.range(-0.05, 0.05);
    glassGrad(m, x, y, C, C, [120 * t, 150 * t, 168 * t], [58 * t, 84 * t, 104 * t]);
    m.fillStyle = rgb(48, 58, 66); m.fillRect(x, y + 52, C, 12);
    m.fillStyle = rgb(170, 180, 186); m.fillRect(x, y, 2, C); m.fillRect(x + 32, y, 1, 52); m.fillRect(x, y + 51, C, 1);
    if (lit) { e.fillStyle = rgb(...lc.map(v => v * 0.8)); e.fillRect(x + 2, y + 2, 62, 49); e.fillStyle = '#000'; e.fillRect(x + 32, y, 1, 52); }
  }, 0.95, { wall: [60, 70, 80] });

  T.deco = facade(37, (m, e, x, y, C, rng, lit, lc) => {
    m.fillStyle = rgb(236, 226, 206); m.fillRect(x, y, 10, C); m.fillRect(x + 54, y, 10, C);
    m.fillStyle = 'rgba(0,0,0,0.12)'; m.fillRect(x + 10, y, 2, C); m.fillRect(x + 52, y, 2, C);
    m.fillStyle = rgb(150, 120, 90); m.fillRect(x + 18, y + 50, 28, 8);
    m.fillStyle = rgb(60, 56, 52); m.fillRect(x + 17, y + 4, 30, 44);
    glassGrad(m, x + 19, y + 6, 26, 40, [100, 116, 130], [48, 56, 68]);
    m.fillStyle = rgb(200, 190, 170); m.fillRect(x + 31, y + 6, 2, 40); m.fillRect(x + 19, y + 24, 26, 2);
    if (lit) { e.fillStyle = rgb(...lc); e.fillRect(x + 19, y + 6, 26, 40); e.fillStyle = '#000'; e.fillRect(x + 31, y + 6, 2, 40); e.fillRect(x + 19, y + 24, 26, 2); }
  }, 0.95, { wall: [222, 208, 182] });

  T.stucco = facade(41, (m, e, x, y, C, rng, lit, lc) => {
    if (rng.next() < 0.12) return; // blank wall cell
    const closed = rng.next() < 0.25;
    m.fillStyle = 'rgba(80,60,40,0.18)'; m.fillRect(x + 18, y + 12, 28, 40);
    m.fillStyle = rgb(48, 42, 40); m.fillRect(x + 22, y + 14, 20, 34);
    m.fillStyle = rgb(240, 236, 226); m.fillRect(x + 20, y + 48, 24, 3);
    const sh = rng.pick([[70, 100, 80], [60, 90, 110], [120, 80, 50], [70, 100, 80]]);
    m.fillStyle = rgb(...sh);
    if (closed) { m.fillRect(x + 22, y + 14, 20, 34); m.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 34; k += 4) m.fillRect(x + 22, y + 14 + k, 20, 1); }
    else { m.fillRect(x + 14, y + 14, 8, 34); m.fillRect(x + 42, y + 14, 8, 34); m.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 34; k += 4) { m.fillRect(x + 14, y + 14 + k, 8, 1); m.fillRect(x + 42, y + 14 + k, 8, 1); } }
    if (y < 448 && rng.next() < 0.3) { m.fillStyle = rgb(40, 36, 34); m.fillRect(x + 16, y + 44, 32, 2); for (let k = 0; k < 32; k += 4) m.fillRect(x + 16 + k, y + 44, 1, 8); m.fillRect(x + 16, y + 52, 32, 2); }
    if (lit && !closed) { e.fillStyle = rgb(...lc); e.fillRect(x + 22, y + 14, 20, 34); }
  }, 0.95, { wall: [244, 238, 226], wallNoise: 18 });

  T.hotel = facade(53, (m, e, x, y, C, rng, lit, lc) => {
    glassGrad(m, x, y + 16, C, 32, [96, 150, 160], [50, 90, 104]);
    m.fillStyle = rgb(246, 244, 238); m.fillRect(x, y + 48, C, 8);
    m.fillStyle = 'rgba(0,0,0,0.25)'; m.fillRect(x, y + 56, C, 3);
    m.fillStyle = rgb(236, 232, 224); m.fillRect(x, y + 16, 4, 32);
    m.fillStyle = 'rgba(30,40,45,0.6)'; m.fillRect(x, y + 40, C, 1); for (let k = 2; k < C; k += 6) m.fillRect(x + k, y + 40, 1, 8);
    if (lit) { e.fillStyle = rgb(...lc); e.fillRect(x + 4, y + 16, 60, 24); }
  }, 0.95, { wall: [244, 240, 232] });

  T.brick = facade(67, (m, e, x, y, C, rng, lit, lc) => {
    for (let r = 0; r < 8; r++) for (let k = -1; k < 4; k++) {
      const bx = x + k * 16 + (r % 2) * 8, by = y + r * 8;
      const t = rng.range(0.82, 1.12);
      m.fillStyle = rgb(150 * t, 74 * t, 52 * t); m.fillRect(Math.max(x, bx), by, Math.min(15, x + C - bx), 7);
    }
    m.fillStyle = rgb(120, 110, 100); m.fillRect(x + 6, y + 8, 52, 44);
    glassGrad(m, x + 8, y + 10, 48, 40, [96, 108, 112], [52, 58, 62]);
    m.fillStyle = rgb(70, 74, 70); for (let k = 0; k < 4; k++) m.fillRect(x + 8 + k * 12, y + 10, 1, 40); for (let k = 0; k < 4; k++) m.fillRect(x + 8, y + 10 + k * 10, 48, 1);
    m.fillStyle = rgb(190, 175, 150); m.fillRect(x + 5, y + 52, 54, 4);
    if (lit) { e.fillStyle = rgb(...lc.map(v => v * 0.7)); e.fillRect(x + 8, y + 10, 48, 40); }
  }, 0.95, { wall: [110, 100, 92] });

  T.metal = facade(79, (m, e, x, y, C, rng, lit, lc) => {
    for (let k = 0; k < C; k += 4) { m.fillStyle = k % 8 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.10)'; m.fillRect(x + k, y, 2, C); }
    m.fillStyle = rgb(70, 76, 80); m.fillRect(x, y + 6, C, 14);
    glassGrad(m, x, y + 7, C, 12, [150, 170, 180], [90, 104, 112]);
    m.fillStyle = 'rgba(0,0,0,0.3)'; m.fillRect(x, y + 20, C, 2);
    if (lit) { e.fillStyle = rgb(...lc.map(v => v * 0.6)); e.fillRect(x, y + 7, C, 12); }
  }, 0.95, { wall: [205, 205, 205], wallNoise: 8 });

  // Storefront podium: 8 cells x 1 row (512 x 128)
  {
    const rng = new RNG(97), cm = canvas(512, 128), ce = canvas(512, 128);
    const m = cm.getContext('2d'), e = ce.getContext('2d');
    noiseFill(m, 512, 128, [196, 186, 170], 10, rng, 2);
    e.fillStyle = '#000'; e.fillRect(0, 0, 512, 128);
    const awn = [[200, 70, 60], [40, 110, 120], [220, 170, 60], [60, 90, 150], [140, 60, 90], [70, 130, 80]];
    for (let i = 0; i < 8; i++) {
      const x = i * 64;
      const sc = rng.pick(awn);
      m.fillStyle = rgb(50, 44, 40); m.fillRect(x + 4, y0(4), 56, 18);
      if (rng.next() < 0.7) { m.fillStyle = rgb(...sc.map(v => v * 1.1)); m.fillRect(x + 10, 8, 44, 10); e.fillStyle = rgb(...sc.map(v => Math.min(255, v * 1.6))); e.fillRect(x + 10, 8, 44, 10); }
      // awning stripes
      if (rng.next() < 0.6) { for (let k = 0; k < 56; k += 8) { m.fillStyle = k % 16 ? rgb(240, 236, 226) : rgb(...sc); m.fillRect(x + 4 + k, 26, 8, 12); } m.fillStyle = 'rgba(0,0,0,0.3)'; m.fillRect(x + 4, 38, 56, 3); }
      m.fillStyle = rgb(40, 38, 36); m.fillRect(x + 4, 42, 56, 78);
      glassGrad(m, x + 6, 44, 52, 74, [110, 100, 86], [60, 54, 48]);
      m.fillStyle = rgb(40, 38, 36); m.fillRect(x + 31, 44, 2, 74);
      const lc = rng.pick(LIT);
      e.fillStyle = rgb(...lc.map(v => v * rng.range(0.7, 1.0))); e.fillRect(x + 6, 44, 52, 74); e.fillStyle = '#000'; e.fillRect(x + 31, 44, 2, 74);
      e.fillStyle = 'rgba(0,0,0,0.5)'; e.fillRect(x + 6, 100, 52, 18);
    }
    function y0(v) { return v; }
    T.shop = { map: tex(cm), emissive: tex(ce) };
  }

  // Neutral detail textures (tinted by vertex colours)
  {
    const rng = new RNG(101), c = canvas(256, 256), m = c.getContext('2d');
    noiseFill(m, 256, 256, [200, 200, 200], 30, rng, 2);
    for (let i = 0; i < 400; i++) { m.fillStyle = `rgba(${rng.next() < 0.5 ? '0,0,0' : '255,255,255'},0.15)`; m.fillRect(rng.next() * 256, rng.next() * 256, 3, 3); }
    T.gravel = tex(c);
  }
  {
    const rng = new RNG(103), c = canvas(256, 256), m = c.getContext('2d');
    noiseFill(m, 256, 256, [222, 220, 214], 14, rng, 2);
    m.fillStyle = 'rgba(70,60,50,0.35)';
    for (let k = 0; k < 256; k += 32) { m.fillRect(0, k, 256, 2); }
    for (let r = 0; r < 8; r++) for (let k = 0; k < 256; k += 32) m.fillRect(k + (r % 2) * 16, r * 32, 2, 32);
    T.paving = tex(c);
  }
  {
    const rng = new RNG(107), c = canvas(256, 256), m = c.getContext('2d');
    noiseFill(m, 256, 256, [205, 205, 205], 40, rng, 4);
    for (let i = 0; i < 2500; i++) { const v = rng.range(150, 255); m.fillStyle = rgb(v, v, v); m.fillRect(rng.next() * 256, rng.next() * 256, 1, rng.range(2, 4)); }
    T.grass = tex(c);
  }
  // roof tiles (terracotta, along u = eave, v = slope)
  {
    const rng = new RNG(109), c = canvas(256, 256), m = c.getContext('2d');
    m.fillStyle = rgb(170, 80, 50); m.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 16; r++) for (let k = 0; k < 16; k++) {
      const t = rng.range(0.8, 1.15), x = k * 16 + (r % 2) * 8, y = r * 16;
      const g = m.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, rgb(120 * t, 52 * t, 32 * t)); g.addColorStop(0.5, rgb(206 * t, 104 * t, 66 * t)); g.addColorStop(1, rgb(130 * t, 58 * t, 36 * t));
      m.fillStyle = g; m.fillRect(x, y, 16, 15); m.fillRect(x - 256, y, 16, 15);
      m.fillStyle = 'rgba(40,15,5,0.5)'; m.fillRect(x, y + 14, 16, 2); m.fillRect(x - 256, y + 14, 16, 2);
    }
    T.tiles = tex(c);
  }
  // asphalt
  const asphalt = (rng, w, h) => { const c = canvas(w, h), m = c.getContext('2d'); noiseFill(m, w, h, [62, 62, 66], 16, rng, 2);
    for (let i = 0; i < 60; i++) { m.fillStyle = `rgba(0,0,0,${rng.range(0.03, 0.1)})`; m.beginPath(); m.ellipse(rng.next() * w, rng.next() * h, rng.range(4, 30), rng.range(4, 30), 0, 0, 7); m.fill(); }
    // stage 4: patched repairs, cracks and oil stains
    for (let i = 0; i < 3; i++) { const t = rng.range(0.82, 0.95); m.fillStyle = `rgba(${48 * t | 0},${48 * t | 0},${52 * t | 0},0.55)`; m.fillRect(rng.next() * w, rng.next() * h, rng.range(14, 46), rng.range(10, 60)); }
    m.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      let x = rng.next() * w, y = rng.next() * h; m.strokeStyle = `rgba(16,16,18,${rng.range(0.35, 0.7)})`; m.lineWidth = rng.range(0.6, 1.4);
      m.beginPath(); m.moveTo(x, y); const n = 3 + (rng.next() * 6 | 0); for (let k = 0; k < n; k++) { x += rng.range(-9, 9); y += rng.range(-9, 9); m.lineTo(x, y); } m.stroke();
    }
    for (let i = 0; i < 10; i++) { const g = m.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(10,10,12,0.35)'); g.addColorStop(1, 'rgba(10,10,12,0)'); m.save(); m.translate(rng.next() * w, rng.next() * h); m.scale(rng.range(3, 9), rng.range(3, 12)); m.fillStyle = g; m.beginPath(); m.arc(0, 0, 1, 0, 7); m.fill(); m.restore(); }
    return c; };
  // worn paint: knock specks out of the road markings
  const wearPaint = (m, w, h, rng) => { m.save(); m.globalCompositeOperation = 'source-atop'; for (let i = 0; i < w * h / 150; i++) { m.fillStyle = `rgba(70,70,74,${rng.range(0.3, 0.8)})`; m.fillRect(rng.next() * w, rng.next() * h, rng.range(1, 3), rng.range(1, 4)); } m.restore(); };
  {
    const rng = new RNG(113);
    T.asphalt = tex(asphalt(rng, 256, 256));
    // avenue: 20 m across (256px), 16 m along (512px)
    const ppm = 256 / 20;
    let c = asphalt(rng, 256, 512), m = c.getContext('2d');
    m.fillStyle = 'rgba(0,0,0,0.12)'; m.fillRect(36, 0, 22, 512); m.fillRect(198, 0, 22, 512); m.fillRect(100, 0, 22, 512); m.fillRect(134, 0, 22, 512);
    m.fillStyle = rgb(232, 228, 214); m.fillRect(0.4 * ppm, 0, 3, 512); m.fillRect(256 - 0.4 * ppm - 3, 0, 3, 512);
    m.fillStyle = rgb(232, 228, 214); for (const lx of [5, 15]) for (let v = 0; v < 512; v += 256) m.fillRect(lx * ppm - 1.5, v, 3, 3 * 32);
    m.fillStyle = rgb(230, 180, 60); m.fillRect(128 - 5, 0, 3, 512); m.fillRect(128 + 2, 0, 3, 512);
    wearPaint(m, 256, 512, rng); T.roadAvenue = tex(c);
    // street: 12 m across
    const pps = 256 / 12;
    c = asphalt(rng, 256, 512); m = c.getContext('2d');
    m.fillStyle = 'rgba(0,0,0,0.12)'; m.fillRect(40, 0, 26, 512); m.fillRect(190, 0, 26, 512);
    m.fillStyle = rgb(232, 228, 214); m.fillRect(0.3 * pps, 0, 3, 512); m.fillRect(256 - 0.3 * pps - 3, 0, 3, 512);
    m.fillStyle = rgb(230, 180, 60); for (let v = 0; v < 512; v += 256) m.fillRect(128 - 2, v + 32, 4, 128);
    wearPaint(m, 256, 512, rng); T.roadStreet = tex(c);
    // cobbles (alleys, old-town junctions): world-tiled 4m
    c = canvas(256, 256); m = c.getContext('2d');
    m.fillStyle = rgb(70, 64, 58); m.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 16; r++) for (let k = -1; k < 17; k++) {
      const t = rng.range(0.75, 1.2), x = k * 16 + (r % 2) * 8, y = r * 16;
      m.fillStyle = rgb(150 * t, 138 * t, 120 * t); m.beginPath(); m.roundRect ? m.roundRect(x + 1, y + 1, 14, 14, 4) : m.rect(x + 1, y + 1, 14, 14); m.fill();
    }
    T.cobble = tex(c);
    // crosswalk: 1m across repeat, half white
    c = canvas(64, 64); m = c.getContext('2d'); noiseFill(m, 64, 64, [62, 62, 66], 16, rng, 2);
    m.fillStyle = rgb(226, 224, 214); m.fillRect(0, 4, 34, 56);
    wearPaint(m, 64, 64, rng); T.crosswalk = tex(c);
  }
  // water normal map from summed waves
  {
    const S = 256, c = canvas(S, S), m = c.getContext('2d'), img = m.createImageData(S, S);
    const rng = new RNG(127);
    const waves = []; for (let i = 0; i < 14; i++) waves.push({ kx: rng.int(-6, 6), ky: rng.int(1, 8) * (rng.next() < 0.5 ? -1 : 1), a: rng.range(0.4, 1) / (i + 2), p: rng.next() * 6.28 });
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let dx = 0, dy = 0;
      for (const w of waves) { const ph = (w.kx * x + w.ky * y) / S * Math.PI * 2 + w.p; const cs = Math.cos(ph) * w.a; dx += cs * w.kx; dy += cs * w.ky; }
      const nx = -dx * 0.08, ny = -dy * 0.08, nz = 1; const l = Math.hypot(nx, ny, nz);
      const k = (y * S + x) * 4; img.data[k] = (nx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[k + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
    }
    m.putImageData(img, 0, 0);
    T.waterNormal = tex(c, false);
  }
  // soft glow sprite
  {
    const c = canvas(64, 64), m = c.getContext('2d');
    const g = m.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,240,210,0.6)'); g.addColorStop(1, 'rgba(255,200,140,0)');
    m.fillStyle = g; m.fillRect(0, 0, 64, 64);
    T.glow = tex(c, true, false);
  }
  return T;
}
