/**
 * Procedural Canvas2D PBR Textures & Shared Material Library for Solmara.
 * Zero external image downloads. Tuned for luminous Mediterranean golden-hour color,
 * sunlit sky-reflective aquamarine glass, crisp architectural detail, and zero stretching.
 */

import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function createAsphaltTextures(anisotropy) {
  const size = 256;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  ctx.fillStyle = '#40454c';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n1 = hash2(x, y);
      const n2 = hash2(Math.floor(x / 3), Math.floor(y / 3));
      const v = (n1 - 0.5) * 18 + (n2 - 0.5) * 10;
      d[i] = Math.max(0, Math.min(255, 67 + v));
      d[i + 1] = Math.max(0, Math.min(255, 70 + v));
      d[i + 2] = Math.max(0, Math.min(255, 76 + v));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  ctx.strokeStyle = 'rgba(32, 34, 38, 0.18)';
  ctx.lineWidth = 1.2;
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    let px = hash2(k, 11) * size;
    let py = hash2(k, 23) * size;
    ctx.moveTo(px, py);
    for (let s = 0; s < 6; s++) {
      px += (hash2(k * 7 + s, 3) - 0.5) * 32;
      py += (hash2(k * 7 + s, 9) - 0.5) * 32;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  return { map: finalizeTexture(diff, { srgb: true, anisotropy }) };
}

function createCobbleTextures(anisotropy) {
  const size = 256;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  const bump = makeCanvas(size, size);
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#8d7f6f';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, 0, size, size);

  const rows = 12, cols = 8;
  const rh = size / rows, cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const h = hash2(c + r * 17, r * 31);
      const x = c * cw + offset + 1.5;
      const y = r * rh + 1.5;
      const w = cw - 3.0;
      const ht = rh - 3.0;

      const baseR = 178 + Math.floor((h - 0.5) * 34);
      const baseG = 160 + Math.floor((h - 0.5) * 28);
      const baseB = 138 + Math.floor((h - 0.5) * 24);
      ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      ctx.beginPath();
      ctx.roundRect(x, y, w, ht, 3);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,246,232,0.16)';
      ctx.fillRect(x + 2, y + 1, w - 4, 2.5);

      bctx.fillStyle = `rgb(${180 + Math.floor(h * 55)},${180 + Math.floor(h * 55)},${180 + Math.floor(h * 55)})`;
      bctx.beginPath();
      bctx.roundRect(x, y, w, ht, 3);
      bctx.fill();
    }
  }

  return {
    map: finalizeTexture(diff, { srgb: true, anisotropy }),
    bumpMap: finalizeTexture(bump, { srgb: false, anisotropy }),
  };
}

function createSidewalkTextures(anisotropy) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e5dac7';
  ctx.fillRect(0, 0, size, size);

  const grid = 4;
  const step = size / grid;
  for (let r = 0; r < grid; r++) {
    for (let col = 0; col < grid; col++) {
      const h = hash2(col * 13, r * 29);
      const tint = Math.floor((h - 0.5) * 14);
      ctx.fillStyle = `rgb(${228 + tint},${217 + tint},${199 + tint})`;
      ctx.fillRect(col * step + 2, r * step + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = 'rgba(135, 122, 105, 0.38)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= grid; i++) {
    const p = i * step;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }
  for (let i = 0; i < 600; i++) {
    const px = hash2(i, 1) * size;
    const py = hash2(i, 2) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,242,0.28)' : 'rgba(135,122,108,0.18)';
    ctx.fillRect(px, py, 2, 2);
  }
  return { map: finalizeTexture(c, { srgb: true, anisotropy }) };
}

function createTerracottaTextures(anisotropy) {
  const size = 256;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  const bump = makeCanvas(size, size);
  const bctx = bump.getContext('2d');

  ctx.fillStyle = '#ebe2dc';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const cols = 10, rows = 10;
  const cw = size / cols, rh = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const h = hash2(c * 19 + r, r * 37);
      const v = Math.floor(218 + (h - 0.5) * 38);
      const x = c * cw, y = r * rh;

      const grad = ctx.createLinearGradient(x, y, x + cw, y);
      grad.addColorStop(0.0, `rgb(${v - 38},${v - 42},${v - 44})`);
      grad.addColorStop(0.45, `rgb(${Math.min(255, v + 22)},${Math.min(255, v + 18)},${Math.min(255, v + 14)})`);
      grad.addColorStop(1.0, `rgb(${v - 34},${v - 38},${v - 40})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cw, rh);

      ctx.fillStyle = 'rgba(42, 20, 14, 0.30)';
      ctx.fillRect(x, y + rh - 3.5, cw, 3.5);

      const bGrad = bctx.createLinearGradient(x, y, x + cw, y);
      bGrad.addColorStop(0, '#505050');
      bGrad.addColorStop(0.5, '#e8e8e8');
      bGrad.addColorStop(1, '#505050');
      bctx.fillStyle = bGrad;
      bctx.fillRect(x, y, cw, rh - 2);
      bctx.fillStyle = '#262626';
      bctx.fillRect(x, y + rh - 2, cw, 2);
    }
  }

  return {
    map: finalizeTexture(diff, { srgb: true, anisotropy }),
    bumpMap: finalizeTexture(bump, { srgb: false, anisotropy }),
  };
}

function createStuccoTexture(anisotropy) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f2ee';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n1 = hash2(x, y);
      const n2 = hash2(Math.floor(x / 6), Math.floor(y / 6));
      const v = (n1 - 0.5) * 12 + (n2 - 0.5) * 14;
      const base = 242 + v;
      d[i] = Math.max(0, Math.min(255, base));
      d[i + 1] = Math.max(0, Math.min(255, base - 1));
      d[i + 2] = Math.max(0, Math.min(255, base - 2));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { map: finalizeTexture(c, { srgb: true, anisotropy }) };
}

/** Sunlit Travertine Art-Deco Facade with Cerulean-Teal Sky Glass & Subtle Golden Rooms */
function createArtDecoFacade(anisotropy) {
  const size = 512;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  const em = makeCanvas(size, size);
  const ectx = em.getContext('2d');
  const rough = makeCanvas(size, size);
  const rctx = rough.getContext('2d');

  ctx.fillStyle = '#ebe3d6';
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#d6d6d6';
  rctx.fillRect(0, 0, size, size);

  // Subtle weathered travertine stone grain across the facade
  for (let i = 0; i < 1400; i++) {
    const px = hash2(i, 3) * size;
    const py = hash2(i, 11) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,246,0.14)' : 'rgba(92,80,68,0.09)';
    ctx.fillRect(px, py, 4, 2);
  }

  const cols = 4, rows = 4;
  const cw = size / cols, rh = size / rows;

  for (let c = 0; c <= cols; c++) {
    const px = c * cw;
    ctx.fillStyle = '#f3ede2';
    ctx.fillRect(px - 11, 0, 22, size);
    ctx.fillStyle = 'rgba(72, 62, 52, 0.28)';
    ctx.fillRect(px - 13, 0, 2.5, size);
    ctx.fillRect(px + 10.5, 0, 2.5, size);
  }

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    // Limestone spandrel + cornice AO drop-shadow for architectural depth
    ctx.fillStyle = '#e0d6c6';
    ctx.fillRect(0, y0, size, 28);
    ctx.fillStyle = '#b99352';
    ctx.fillRect(0, y0 + 24, size, 3.5);
    const aoGrad = ctx.createLinearGradient(0, y0 + 27.5, 0, y0 + 40);
    aoGrad.addColorStop(0, 'rgba(32, 26, 20, 0.26)');
    aoGrad.addColorStop(1, 'rgba(32, 26, 20, 0)');
    ctx.fillStyle = aoGrad;
    ctx.fillRect(0, y0 + 27.5, size, 12.5);

    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 18;
      const wy = y0 + 34;
      const ww = cw - 36;
      const wh = rh - 44;

      // Deep recessed stone window reveal + bronze casing
      ctx.fillStyle = '#36393c';
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 7);
      ctx.fillStyle = '#24272a';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 3);

      const hWin = hash2(c * 7 + 3, r * 13 + 5);
      const dayLit = hWin < 0.14;
      const nightLit = hWin < 0.44;
      const g = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      if (dayLit) {
        g.addColorStop(0, '#b5a284');
        g.addColorStop(0.55, '#dfc492');
        g.addColorStop(1, '#7c6646');
      } else {
        // Realistic architectural dark-cerulean reflective glazing (not flat pastel!)
        g.addColorStop(0, '#2a4a5e');
        g.addColorStop(0.5, '#3e6a7e');
        g.addColorStop(1, '#1e3545');
      }
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);

      rctx.fillStyle = '#1e1e1e';
      rctx.fillRect(wx, wy, ww, wh);

      // Subtle architectural interior depth & venetian shade
      ctx.fillStyle = 'rgba(12, 22, 30, 0.34)';
      ctx.fillRect(wx, wy, ww, wh * 0.26);

      // Crisp anodized mullions
      ctx.fillStyle = '#c8bea8';
      ctx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
      ctx.fillRect(wx, wy + wh * 0.44, ww, 2.5);

      if (nightLit) {
        const tone = hash2(c * 29 + 1, r * 17 + 9);
        const dim = hash2(c * 13 + 7, r * 31 + 2);
        ectx.fillStyle =
          tone < 0.40 ? '#e6be78'
          : tone < 0.68 ? '#ffdca0'
          : tone < 0.85 ? '#a8cee6'
          : dim < 0.5 ? '#c49658' : '#ffe9be';
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        ectx.fillStyle = '#241e18';
        ectx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
        ectx.fillRect(wx, wy + wh * 0.44, ww, 2.5);
      }
    }
  }

  return {
    map: finalizeTexture(diff, { srgb: true, anisotropy }),
    emissiveMap: finalizeTexture(em, { srgb: true, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, anisotropy }),
  };
}

/** Realistic Reflective Coastal Architectural Glass Curtain Wall (Deep Slate-Marine Glazing) */
function createGlassCurtainFacade(anisotropy) {
  const size = 512;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  const em = makeCanvas(size, size);
  const ectx = em.getContext('2d');
  const rough = makeCanvas(size, size);
  const rctx = rough.getContext('2d');

  ctx.fillStyle = '#254254';
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#262626';
  rctx.fillRect(0, 0, size, size);

  const cols = 6, rows = 5;
  const cw = size / cols, rh = size / rows;

  for (let r = 0; r < rows; r++) {
    const floorLitSeed = hash2(r * 19 + 4, 7);
    for (let c = 0; c < cols; c++) {
      const x = c * cw, y = r * rh;
      const h = hash2(c * 17 + 1, r * 23 + 7);
      const dayLit = (floorLitSeed < 0.18 && c >= 1 && c <= 4 && h < 0.40) || h < 0.05;
      const nightLit = (floorLitSeed < 0.52 && h < 0.56) || h < 0.14;

      const grad = ctx.createLinearGradient(x, y, x + cw, y + rh);
      if (dayLit) {
        grad.addColorStop(0, '#6a8e98');
        grad.addColorStop(0.5, '#bfa57c');
        grad.addColorStop(1, '#4c6572');
      } else {
        const shade = Math.floor((h - 0.5) * 18);
        grad.addColorStop(0, `rgb(${64 + shade},${106 + shade},${128 + shade})`);
        grad.addColorStop(0.5, `rgb(${40 + shade},${76 + shade},${98 + shade})`);
        grad.addColorStop(1, `rgb(${26 + shade},${52 + shade},${70 + shade})`);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);

      // Subtle architectural interior blinds silhouette
      ctx.fillStyle = 'rgba(10, 20, 28, 0.24)';
      ctx.fillRect(x + 2, y + 2, cw - 4, rh * 0.24);

      // Subtle glass sheen diagonal
      ctx.fillStyle = 'rgba(235, 245, 255, 0.10)';
      ctx.beginPath();
      ctx.moveTo(x + 3, y + rh * 0.62);
      ctx.lineTo(x + cw * 0.62, y + 3);
      ctx.lineTo(x + cw * 0.80, y + 3);
      ctx.lineTo(x + 3, y + rh * 0.80);
      ctx.closePath();
      ctx.fill();

      // Brushed champagne-limestone floor slab spandrel (matte roughness)
      ctx.fillStyle = 'rgba(188, 178, 162, 0.86)';
      ctx.fillRect(x + 2, y + rh - 20, cw - 4, 18);
      rctx.fillStyle = '#c8c8c8';
      rctx.fillRect(x + 2, y + rh - 20, cw - 4, 18);

      if (nightLit) {
        const tint = hash2(c * 31 + 3, r * 11 + 5);
        ectx.fillStyle = tint < 0.44 ? '#f2cc84' : tint < 0.72 ? '#9cd3eb' : tint < 0.88 ? '#ffdba0' : '#c9a062';
        ectx.fillRect(x + 4, y + 6, cw - 8, rh - 28);
      }
    }
  }

  // Anodized dark-champagne aluminum mullions
  ctx.fillStyle = '#aba294';
  rctx.fillStyle = '#909090';
  for (let c = 0; c <= cols; c++) {
    ctx.fillRect(c * cw - 2, 0, 4, size);
    rctx.fillRect(c * cw - 2, 0, 4, size);
  }
  for (let r = 0; r <= rows; r++) {
    ctx.fillRect(0, r * rh - 2.5, size, 5);
    rctx.fillRect(0, r * rh - 2.5, size, 5);
  }

  return {
    map: finalizeTexture(diff, { srgb: true, anisotropy }),
    emissiveMap: finalizeTexture(em, { srgb: true, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, anisotropy }),
  };
}

/** Sun-Baked Mediterranean Stucco + Shuttered Windows (Solvana Alta & Canale Verde) */
function createMedFacade(anisotropy) {
  const size = 512;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  const em = makeCanvas(size, size);
  const ectx = em.getContext('2d');

  ctx.fillStyle = '#f5f2ec';
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const px = hash2(i, 5) * size;
    const py = hash2(i, 9) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(130,110,90,0.08)';
    ctx.fillRect(px, py, 3, 2);
  }

  const cols = 4, rows = 3;
  const cw = size / cols, rh = size / rows;

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    ctx.fillStyle = 'rgba(255,252,246,0.58)';
    ctx.fillRect(0, y0, size, 8);
    ctx.fillStyle = 'rgba(110,90,72,0.18)';
    ctx.fillRect(0, y0 + 8, size, 3);

    for (let c = 0; c < cols; c++) {
      const cx = c * cw + cw * 0.5;
      const wy = y0 + 36;
      const ww = 40;
      const wh = 80;
      const wx = cx - ww * 0.5;

      const shutterColor = (c + r) % 2 === 0 ? '#407575' : '#537258';
      ctx.fillStyle = shutterColor;
      ctx.fillRect(wx - 19, wy, 17, wh);
      ctx.fillRect(wx + ww + 2, wy, 17, wh);
      ctx.fillStyle = 'rgba(15, 28, 28, 0.28)';
      for (let ly = wy + 6; ly < wy + wh - 4; ly += 7) {
        ctx.fillRect(wx - 17, ly, 13, 2);
        ctx.fillRect(wx + ww + 4, ly, 13, 2);
      }

      // Whitewashed stone arch lintel & sill
      ctx.fillStyle = '#fcf8f0';
      ctx.fillRect(wx - 5, wy - 7, ww + 10, 9);
      ctx.fillRect(wx - 8, wy + wh, ww + 16, 8);

      const hMed = hash2(c * 11 + 2, r * 19 + 4);
      const dayLit = hMed < 0.18;
      const nightLit = hMed < 0.58;
      ctx.fillStyle = dayLit ? '#e8bd7a' : '#3a596b';
      ctx.fillRect(wx, wy, ww, wh);

      ctx.fillStyle = '#f2eadc';
      ctx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
      ctx.fillRect(wx, wy + wh * 0.45, ww, 3);

      // Wrought-iron Juliet railing
      ctx.fillStyle = '#333130';
      ctx.fillRect(wx - 6, wy + wh - 24, ww + 12, 3);
      ctx.fillRect(wx - 6, wy + wh - 2, ww + 12, 3);
      for (let bx = wx - 4; bx <= wx + ww + 4; bx += 7) {
        ctx.fillRect(bx, wy + wh - 24, 2, 24);
      }

      if (nightLit) {
        ectx.fillStyle = hMed < 0.30 ? '#ffcf80' : '#ffdfa6';
        ectx.fillRect(wx + 3, wy + 3, ww - 6, wh - 28);
      }
    }
  }

  return {
    map: finalizeTexture(diff, { srgb: true, anisotropy }),
    emissiveMap: finalizeTexture(em, { srgb: true, anisotropy }),
  };
}

function createHotelFacade(anisotropy) {
  const size = 512;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  const em = makeCanvas(size, size);
  const ectx = em.getContext('2d');

  ctx.fillStyle = '#faf6ef';
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const rows = 4;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, y0, size, 36);
    ctx.fillStyle = 'rgba(65, 92, 108, 0.22)';
    ctx.fillRect(0, y0 + 36, size, 11);

    const cols = 4;
    const cw = size / cols;
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 10;
      const wy = y0 + 46;
      const ww = cw - 20;
      const wh = rh - 52;
      const hHot = hash2(c * 13, r * 29 + 1);
      const dayLit = hHot < 0.18;
      const nightLit = hHot < 0.56;

      ctx.fillStyle = dayLit ? '#edd099' : '#4a8fa3';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = '#f7f3eb';
      ctx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);

      if (nightLit) {
        ectx.fillStyle = hHot < 0.35 ? '#ffdca0' : '#ffe8be';
        ectx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
      }
    }
  }

  return {
    map: finalizeTexture(diff, { srgb: true, anisotropy }),
    emissiveMap: finalizeTexture(em, { srgb: true, anisotropy }),
  };
}

function createIndustrialFacade(anisotropy) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const em = makeCanvas(size, size);
  const ectx = em.getContext('2d');
  ctx.fillStyle = '#dfd9d1';
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, 0, 3, size);
    ctx.fillStyle = 'rgba(55,50,48,0.18)';
    ctx.fillRect(x + 4, 0, 3, size);
  }

  for (let i = 0; i < 4; i++) {
    const wx = i * 64 + 10;
    const wy = 28;
    ctx.fillStyle = '#47606b';
    ctx.fillRect(wx, wy, 44, 48);
    ctx.strokeStyle = '#d1cbc2';
    ctx.lineWidth = 2;
    ctx.strokeRect(wx, wy, 44, 48);
    ctx.beginPath();
    ctx.moveTo(wx + 22, wy); ctx.lineTo(wx + 22, wy + 48);
    ctx.moveTo(wx, wy + 24); ctx.lineTo(wx + 44, wy + 24);
    ctx.stroke();

    if (i % 2 === 0 || i === 3) {
      ectx.fillStyle = '#ffd58a';
      ectx.fillRect(wx + 3, wy + 3, 38, 42);
    }
  }

  ctx.fillStyle = 'rgba(72, 68, 66, 0.38)';
  ctx.fillRect(0, size - 48, size, 48);

  return {
    map: finalizeTexture(c, { srgb: true, anisotropy }),
    emissiveMap: finalizeTexture(em, { srgb: true, anisotropy }),
  };
}

function createContainerTexture(anisotropy) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ececec';
  ctx.fillRect(0, 0, size, size);

  for (let x = 8; x < size - 8; x += 10) {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x, 12, 4, size - 24);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + 5, 12, 4, size - 24);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.30)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillRect(22, 40, 88, 14);
  ctx.fillRect(22, 62, 48, 8);

  return { map: finalizeTexture(c, { srgb: true, anisotropy }) };
}

function createAwningTexture(anisotropy) {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const stripes = 8;
  const sw = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#9c9c9c';
    ctx.fillRect(i * sw, 0, sw, size);
  }
  return { map: finalizeTexture(c, { srgb: true, anisotropy }) };
}

function createQuayStoneTexture(anisotropy) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d1c5b1';
  ctx.fillRect(0, 0, size, size);

  const rows = 6, cols = 4;
  const rh = size / rows, cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const h = hash2(col + r * 11, r * 19);
      const t = Math.floor((h - 0.5) * 22);
      ctx.fillStyle = `rgb(${210 + t},${197 + t},${176 + t})`;
      ctx.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  const grad = ctx.createLinearGradient(0, size * 0.65, 0, size);
  grad.addColorStop(0, 'rgba(34, 58, 52, 0)');
  grad.addColorStop(1, 'rgba(28, 58, 50, 0.65)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, size * 0.65, size, size * 0.35);

  return { map: finalizeTexture(c, { srgb: true, anisotropy }) };
}

function createWoodPlankTexture(anisotropy) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const planks = 10;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const h = hash2(p, 7);
    const v = Math.floor((h - 0.5) * 24);
    ctx.fillStyle = `rgb(${189 + v},${158 + v},${124 + v})`;
    ctx.fillRect(0, p * ph + 1, size, ph - 2);
    ctx.fillStyle = 'rgba(65, 48, 32, 0.48)';
    ctx.fillRect(0, p * ph, size, 2);
  }
  return { map: finalizeTexture(c, { srgb: true, anisotropy }) };
}

/** Tasteful Ground-Floor Café & Boutique Shopfront (Warm interior, never glaring neon!) */
function createShopfrontTexture(anisotropy) {
  const size = 256;
  const diff = makeCanvas(size, size);
  const ctx = diff.getContext('2d');
  const em = makeCanvas(size, size);
  const ectx = em.getContext('2d');

  ctx.fillStyle = '#e5dbc9'; // Limestone arcade pillars around windows
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const bays = 3;
  const bw = size / bays;
  for (let i = 0; i < bays; i++) {
    const x = i * bw + 12;
    const w = bw - 24;
    // Dark bronze frame
    ctx.fillStyle = '#3b3732';
    ctx.fillRect(x - 3, 30, w + 6, size - 48);

    // Warm sunlit boutique glass with subtle interior shelves & sky glare
    const grad = ctx.createLinearGradient(x, 34, x, size - 20);
    grad.addColorStop(0, '#7299a6');
    grad.addColorStop(0.35, '#a8967d');
    grad.addColorStop(0.75, '#cca672');
    grad.addColorStop(1, '#5c4936');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 34, w, size - 54);

    // Transom bar & mullion
    ctx.fillStyle = '#3b3732';
    ctx.fillRect(x, 72, w, 4);
    ctx.fillRect(x + w * 0.5 - 1.5, 34, 3, size - 54);

    // Soft warm boutique interior glow
    ectx.fillStyle = '#ffd596';
    ectx.fillRect(x + 4, 78, w - 8, size - 108);
  }

  return {
    map: finalizeTexture(diff, { srgb: true, anisotropy }),
    emissiveMap: finalizeTexture(em, { srgb: true, anisotropy }),
  };
}

export function createMaterialLibrary(renderer, assets = null) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = assets?.textures || {};

  // Helper to clone a loaded Poly Haven PBR map with custom repeat scale
  const pbrTex = (key, rx = 1, ry = 1) => {
    const src = tex[key];
    if (!src) return null;
    const t = src.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
  };

  const asphaltTex = createAsphaltTextures(aniso);
  const cobbleTex = createCobbleTextures(aniso);
  const sidewalkTex = createSidewalkTextures(aniso);
  const terracottaTex = createTerracottaTextures(aniso);
  const stuccoTex = createStuccoTexture(aniso);
  const artDecoTex = createArtDecoFacade(aniso);
  const glassTex = createGlassCurtainFacade(aniso);
  const medTex = createMedFacade(aniso);
  const hotelTex = createHotelFacade(aniso);
  const indTex = createIndustrialFacade(aniso);
  const containerTex = createContainerTexture(aniso);
  const awningTex = createAwningTexture(aniso);
  const quayTex = createQuayStoneTexture(aniso);
  const woodTex = createWoodPlankTexture(aniso);
  const shopTex = createShopfrontTexture(aniso);

  const phAsphaltDiff = pbrTex('asphalt_diff', 1.4, 1.4);
  const phAsphaltNor = pbrTex('asphalt_nor', 1.4, 1.4);
  const phAsphaltRough = pbrTex('asphalt_rough', 1.4, 1.4);

  const phCobbleDiff = pbrTex('cobble_diff', 1.5, 1.5);
  const phCobbleNor = pbrTex('cobble_nor', 1.5, 1.5);
  const phCobbleRough = pbrTex('cobble_rough', 1.5, 1.5);

  const phConcDiff = pbrTex('concrete_diff', 1.2, 1.2);
  const phConcNor = pbrTex('concrete_nor', 1.2, 1.2);
  const phConcRough = pbrTex('concrete_rough', 1.2, 1.2);

  const phWallNor = pbrTex('concrete_nor', 2.0, 2.0);
  const phRoofDiff = pbrTex('roof_diff', 1.6, 1.6);
  const phRoofNor = pbrTex('roof_nor', 1.6, 1.6);
  const phRoofRough = pbrTex('roof_rough', 1.6, 1.6);

  return {
    terrain: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      map: stuccoTex.map,
      ...(phWallNor ? { normalMap: phWallNor, normalScale: new THREE.Vector2(0.25, 0.25) } : {}),
    }),
    asphalt: new THREE.MeshStandardMaterial({
      map: phAsphaltDiff || asphaltTex.map,
      ...(phAsphaltNor ? { normalMap: phAsphaltNor, normalScale: new THREE.Vector2(0.85, 0.85) } : {}),
      ...(phAsphaltRough ? { roughnessMap: phAsphaltRough } : {}),
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.05,
    }),
    asphaltWear: new THREE.MeshStandardMaterial({
      color: 0x1b2026,
      roughness: 0.78,
      metalness: 0.04,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    cobble: new THREE.MeshStandardMaterial({
      map: phCobbleDiff || cobbleTex.map,
      ...(phCobbleNor
        ? { normalMap: phCobbleNor, normalScale: new THREE.Vector2(1.15, 1.15) }
        : { bumpMap: cobbleTex.bumpMap, bumpScale: 0.14 }),
      ...(phCobbleRough ? { roughnessMap: phCobbleRough } : {}),
      color: phCobbleDiff ? 0xeee0cc : 0xffffff,
      roughness: 0.90,
      metalness: 0.03,
    }),
    sidewalk: new THREE.MeshStandardMaterial({
      map: phConcDiff || sidewalkTex.map,
      ...(phConcNor ? { normalMap: phConcNor, normalScale: new THREE.Vector2(0.45, 0.45) } : {}),
      ...(phConcRough ? { roughnessMap: phConcRough } : {}),
      color: phConcDiff ? 0xebe0d0 : 0xffffff,
      roughness: 0.84,
      metalness: 0.03,
    }),
    kerbStone: new THREE.MeshStandardMaterial({
      map: phConcDiff || sidewalkTex.map,
      ...(phConcNor ? { normalMap: phConcNor, normalScale: new THREE.Vector2(0.55, 0.55) } : {}),
      color: 0xb5aca0,
      roughness: 0.88,
      metalness: 0.04,
    }),
    roadPaintWhite: new THREE.MeshStandardMaterial({
      color: 0xf4efe4,
      roughness: 0.72,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    roadPaintAmber: new THREE.MeshStandardMaterial({
      color: 0xf0b543,
      roughness: 0.72,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    quayStone: new THREE.MeshStandardMaterial({
      map: quayTex.map,
      ...(phWallNor ? { normalMap: phWallNor, normalScale: new THREE.Vector2(0.42, 0.42) } : {}),
      roughness: 0.86,
      metalness: 0.04,
    }),
    woodPier: new THREE.MeshStandardMaterial({
      map: woodTex.map,
      roughness: 0.85,
      metalness: 0.02,
    }),
    plazaMarble: new THREE.MeshStandardMaterial({
      map: phConcDiff || sidewalkTex.map,
      ...(phConcNor ? { normalMap: phConcNor, normalScale: new THREE.Vector2(0.28, 0.28) } : {}),
      color: 0xf4ebdd,
      roughness: 0.62,
      metalness: 0.06,
    }),

    stuccoWall: new THREE.MeshStandardMaterial({
      map: stuccoTex.map,
      ...(phWallNor ? { normalMap: phWallNor, normalScale: new THREE.Vector2(0.32, 0.32) } : {}),
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.03,
    }),
    terracottaRoof: new THREE.MeshStandardMaterial({
      map: phRoofDiff || terracottaTex.map,
      ...(phRoofNor
        ? { normalMap: phRoofNor, normalScale: new THREE.Vector2(0.95, 0.95) }
        : { bumpMap: terracottaTex.bumpMap, bumpScale: 0.24 }),
      ...(phRoofRough ? { roughnessMap: phRoofRough } : {}),
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.04,
    }),
    artDecoFacade: new THREE.MeshStandardMaterial({
      map: artDecoTex.map,
      ...(phWallNor ? { normalMap: phWallNor, normalScale: new THREE.Vector2(0.26, 0.26) } : {}),
      emissive: 0xffd794,
      emissiveMap: artDecoTex.emissiveMap,
      emissiveIntensity: 0.22,
      roughnessMap: artDecoTex.roughnessMap,
      roughness: 0.72,
      metalness: 0.22,
      envMapIntensity: 1.35,
      vertexColors: true,
    }),
    glassCurtain: new THREE.MeshStandardMaterial({
      map: glassTex.map,
      emissive: 0xffd794,
      emissiveMap: glassTex.emissiveMap,
      emissiveIntensity: 0.16,
      roughnessMap: glassTex.roughnessMap,
      roughness: 0.20,
      metalness: 0.72,
      envMapIntensity: 1.95,
      vertexColors: true,
    }),
    medFacade: new THREE.MeshStandardMaterial({
      map: medTex.map,
      ...(phWallNor ? { normalMap: phWallNor, normalScale: new THREE.Vector2(0.34, 0.34) } : {}),
      emissive: 0xffcc7c,
      emissiveMap: medTex.emissiveMap,
      emissiveIntensity: 0.18,
      roughness: 0.86,
      metalness: 0.04,
      vertexColors: true,
    }),
    hotelFacade: new THREE.MeshStandardMaterial({
      map: hotelTex.map,
      ...(phWallNor ? { normalMap: phWallNor, normalScale: new THREE.Vector2(0.24, 0.24) } : {}),
      emissive: 0xffd896,
      emissiveMap: hotelTex.emissiveMap,
      emissiveIntensity: 0.18,
      roughness: 0.46,
      metalness: 0.26,
      envMapIntensity: 1.45,
      vertexColors: true,
    }),
    industrialFacade: new THREE.MeshStandardMaterial({
      map: indTex.map,
      ...(phWallNor ? { normalMap: phWallNor, normalScale: new THREE.Vector2(0.42, 0.42) } : {}),
      emissive: 0xffd284,
      emissiveMap: indTex.emissiveMap,
      emissiveIntensity: 0.08,
      roughness: 0.80,
      metalness: 0.28,
      vertexColors: true,
    }),
    containerMetal: new THREE.MeshStandardMaterial({
      map: containerTex.map,
      roughness: 0.56,
      metalness: 0.36,
      vertexColors: true,
    }),
    awningFabric: new THREE.MeshStandardMaterial({
      map: awningTex.map,
      roughness: 0.9,
      metalness: 0.0,
      vertexColors: true,
    }),
    shopfront: new THREE.MeshStandardMaterial({
      map: shopTex.map,
      emissive: 0xffd28c,
      emissiveMap: shopTex.emissiveMap,
      emissiveIntensity: 0.34,
      roughness: 0.32,
      metalness: 0.18,
    }),

    bronzeTrim: new THREE.MeshStandardMaterial({
      color: 0xcfa254,
      roughness: 0.32,
      metalness: 0.75,
      envMapIntensity: 1.3,
    }),
    darkIron: new THREE.MeshStandardMaterial({
      color: 0x2f353b,
      roughness: 0.5,
      metalness: 0.62,
    }),
    concreteDark: new THREE.MeshStandardMaterial({
      color: 0x7c7872,
      roughness: 0.88,
      metalness: 0.04,
      vertexColors: true,
    }),
    whiteMarble: new THREE.MeshStandardMaterial({
      map: stuccoTex.map,
      color: 0xf8f3ea,
      roughness: 0.55,
      metalness: 0.06,
    }),
    copperPatina: new THREE.MeshStandardMaterial({
      color: 0x4ca395,
      roughness: 0.34,
      metalness: 0.52,
      envMapIntensity: 1.25,
    }),
    bridgeVermilion: new THREE.MeshStandardMaterial({
      color: 0xd44935,
      roughness: 0.46,
      metalness: 0.36,
    }),
    craneOrange: new THREE.MeshStandardMaterial({
      color: 0xde5032,
      roughness: 0.5,
      metalness: 0.4,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: 0xffd685,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    }),
    beaconRed: new THREE.MeshStandardMaterial({
      color: 0xff4433,
      emissive: 0xff2c1a,
      emissiveIntensity: 2.3,
      roughness: 0.2,
    }),
    poolWater: new THREE.MeshStandardMaterial({
      color: 0x35b3b8,
      roughness: 0.12,
      metalness: 0.22,
      envMapIntensity: 1.4,
    }),
  };
}
