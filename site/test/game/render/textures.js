// Procedural textures, drawn on canvases at load time: no image files, no
// licences, and the resolution follows the graphics setting. Each texture is
// generated once and cached.
import * as THREE from 'three';
import { valueNoise, fbm, rng, clamp, lerp } from '../core/math.js';

/** @type {Map<string, THREE.Texture>} */
const cache = new Map();
let maxAnisotropy = 4;

/** @param {number} value */
export function setAnisotropy(value) {
  maxAnisotropy = value;
  for (const t of cache.values()) { t.anisotropy = value; t.needsUpdate = true; }
}

/**
 * @param {string} key
 * @param {() => HTMLCanvasElement} draw
 * @param {{ srgb?: boolean, repeat?: boolean }} [opts]
 */
export function cached(key, draw, opts = {}) {
  let tex = cache.get(key);
  if (!tex) {
    tex = new THREE.CanvasTexture(draw());
    if (opts.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
    if (opts.repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAnisotropy;
    cache.set(key, tex);
  }
  return tex;
}

/** @param {number} w @param {number} h */
export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Fills a canvas pixel by pixel. fn returns [r, g, b] in 0..255.
 * @param {number} w @param {number} h @param {(x: number, y: number) => number[]} fn
 */
export function paint(w, h, fn) {
  const c = canvas(w, h);
  const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  const img = ctx.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const col = fn(x, y);
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { c, ctx };
}

/**
 * Seamless fractal noise across a square tile.
 * @param {ReturnType<typeof valueNoise>} noise @param {number} x @param {number} y @param {number} size
 * @param {number} cellsX noise cells across the tile @param {number} cellsY @param {number} [octaves]
 */
export const tile = (noise, x, y, size, cellsX, cellsY = cellsX, octaves = 4) =>
  fbm(noise, (x * cellsX) / size, (y * cellsY) / size, octaves, cellsX, cellsY);

// Ground ---------------------------------------------------------------------

/** Mown couch lawn, tiles every 2 m. @param {number} size */
export function lawnTexture(size) {
  return cached(`lawn${size}`, () => {
    const n = valueNoise(71), n2 = valueNoise(72), n3 = valueNoise(73);
    const { c, ctx } = paint(size, size, (x, y) => {
      const patch = tile(n, x, y, size, 4);
      const blade = tile(n2, x, y, size, 110, 40, 2);
      const dry = tile(n3, x, y, size, 3, 3, 3);
      const t = clamp(0.35 + (patch - 0.5) * 0.7 + (blade - 0.5) * 0.55, 0, 1);
      const yellow = clamp((dry - 0.55) * 2.5, 0, 1) * 0.6;
      return [lerp(lerp(52, 112, t), 150, yellow), lerp(lerp(82, 142, t), 138, yellow), lerp(lerp(26, 52, t), 70, yellow)];
    });
    // loose blades catching the light, and darker ones in shade (short strokes, not dots)
    const r = rng(74), s = size / 256;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.7 * s;
    for (let i = 0; i < 650 * (size / 512) ** 2; i++) {
      const light = r() < 0.55;
      ctx.strokeStyle = light ? `rgba(150,172,82,${0.18 + r() * 0.18})` : `rgba(34,54,18,${0.22 + r() * 0.18})`;
      const x = r() * size, y = r() * size, a = r() * Math.PI, len = (2 + r() * 3.5) * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
    return c;
  }, { repeat: true });
}

/** Packed red Top End dirt, tiles every 2 m. @param {number} size */
export function dirtTexture(size) {
  return cached(`dirt${size}`, () => {
    const n = valueNoise(81), n2 = valueNoise(82);
    const { c, ctx } = paint(size, size, (x, y) => {
      const big = tile(n, x, y, size, 5);
      const grain = tile(n2, x, y, size, 160, 160, 2);
      const t = clamp(0.45 + (big - 0.5) * 0.8 + (grain - 0.5) * 0.45, 0, 1);
      return [lerp(118, 176, t), lerp(58, 96, t), lerp(34, 58, t)];
    });
    // small stones pressed into the dirt: mostly dirt-coloured, a few dark, fewer pale,
    // each with a soft shadow; drawn wrapped so the tile has no seams
    const r = rng(83), s = size / 256;
    const dot = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rad) => {
      for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
        if (x + ox < -rad || x + ox > size + rad || y + oy < -rad || y + oy > size + rad) continue;
        ctx.beginPath(); ctx.arc(x + ox, y + oy, rad, 0, Math.PI * 2); ctx.fill();
      }
    };
    for (let i = 0; i < 420 * (size / 512) ** 2; i++) {
      const x = r() * size, y = r() * size, rad = (0.3 + r() * r() * 1.15) * s;
      ctx.fillStyle = 'rgba(58,24,10,0.3)';
      dot(x + rad * 0.3, y + rad * 0.45, rad * 1.05);
      const tone = r();
      const col = tone < 0.62 ? [150 + r() * 40, 90 + r() * 28, 60 + r() * 22]
        : tone < 0.88 ? [92 + r() * 26, 48 + r() * 18, 28 + r() * 14]
          : [172 + r() * 26, 146 + r() * 26, 118 + r() * 26];
      ctx.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${(0.45 + r() * 0.35).toFixed(2)})`;
      dot(x, y, rad);
    }
    return c;
  }, { repeat: true });
}

/** Broom-finished concrete, tiles every 2 m. @param {number} size */
export function concreteTexture(size) {
  return cached(`concrete${size}`, () => {
    const n = valueNoise(41), n2 = valueNoise(42);
    const { c, ctx } = paint(size, size, (x, y) => {
      const big = tile(n, x, y, size, 4);
      const fine = tile(n2, x, y, size, 170, 170, 2);
      const t = clamp(0.5 + (big - 0.5) * 0.5 + (fine - 0.5) * 0.3, 0, 1);
      return [lerp(118, 170, t), lerp(116, 166, t), lerp(110, 158, t)];
    });
    const r = rng(43), s = size / 256;
    for (let i = 0; i < 6; i++) {
      const x = size * (0.15 + r() * 0.7), y = size * (0.15 + r() * 0.7), rad = (12 + r() * 24) * s;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(40,36,30,${0.12 + r() * 0.12})`); g.addColorStop(1, 'rgba(40,36,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    return c;
  }, { repeat: true });
}

// Building materials ---------------------------------------------------------

/** Face brick veneer, 4 courses x 2 bricks per tile (0.47 m x 0.34 m). @param {number} size */
export function brickTexture(size) {
  return cached(`brick${size}`, () => {
    const w = size, h = Math.round(size * 0.72);
    const c = canvas(w, h), ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    ctx.fillStyle = '#b9ada0'; ctx.fillRect(0, 0, w, h);
    const r = rng(44), n = valueNoise(45);
    const rowH = h / 4, brickW = w / 2, mortar = Math.max(2, size / 110);
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? brickW / 2 : 0;
      for (let k = -1; k < 3; k++) {
        const x = k * brickW + off, y = row * rowH;
        const tone = r();
        ctx.fillStyle = `rgb(${150 + tone * 40},${70 + tone * 25},${50 + tone * 18})`;
        ctx.fillRect(x + mortar / 2, y + mortar / 2, brickW - mortar, rowH - mortar);
        for (let i = 0; i < 40; i++) {
          ctx.fillStyle = `rgba(${n(i, k + row * 3) > 0.5 ? '60,25,15' : '210,150,120'},0.12)`;
          ctx.fillRect(x + r() * brickW, y + r() * rowH, size / 120, size / 120);
        }
      }
    }
    return c;
  }, { repeat: true });
}

/** Colorbond-style corrugated steel stripes (colour only; geometry adds the ribs). */
export function steelTexture() {
  return cached('steel', () => {
    const { c } = paint(256, 256, (x, y) => {
      const t = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 2 * 8);
      const v = 70 + t * 14 + (((x * 13 + y * 7) % 17) / 17) * 4;
      return [v, v + 2, v - 4];
    });
    return c;
  }, { repeat: true });
}

/** Weathered treated pine / hardwood, tiles along the grain (U). @param {number} size */
export function timberTexture(size) {
  return cached(`timber${size}`, () => {
    const n = valueNoise(21), n2 = valueNoise(22);
    const { c } = paint(size, size, (x, y) => {
      const warp = tile(n, x, y, size, 2, 17) * size * 0.12;
      const grain = 0.5 + 0.5 * Math.sin(((y + warp) / size) * Math.PI * 2 * 24);
      const t = clamp(0.45 + (tile(n2, x, y, size, 4, 8) - 0.5) * 0.6 + grain * 0.12, 0, 1);
      return [lerp(130, 196, t), lerp(96, 150, t), lerp(58, 98, t)];
    });
    return c;
  }, { repeat: true });
}

/** Plywood: pale with a wide figure. @param {number} size */
export function plywoodTexture(size) {
  return cached(`ply${size}`, () => {
    const n = valueNoise(31);
    const { c } = paint(size, size, (x, y) => {
      const warp = tile(n, x, y, size, 3, 6, 3) * size * 0.25;
      const fig = 0.5 + 0.5 * Math.sin(((x + warp) / size) * Math.PI * 2 * 6);
      const t = clamp(0.55 + fig * 0.25 + (tile(n, x, y, size, 12, 12, 3) - 0.5) * 0.2, 0, 1);
      return [lerp(176, 226, t), lerp(140, 190, t), lerp(94, 136, t)];
    });
    return c;
  }, { repeat: true });
}

// Workshop -------------------------------------------------------------------

/** Workbench top: three oiled hardwood boards, worn and stained. @param {number} size */
export function benchTopTexture(size) {
  return cached(`bench${size}`, () => {
    const W = size * 2, H = Math.round(size * 0.75);
    const n = valueNoise(11), n2 = valueNoise(12), n3 = valueNoise(13);
    const plank = H / 3, s = W / 2048;
    const { c, ctx } = paint(W, H, (x, y) => {
      const p = Math.floor(y / plank);
      const yy = y + p * 97 * s;
      const warp = fbm(n, x / (700 * s), yy / (40 * s), 4) * 90 * s;
      const grain = 0.5 + 0.5 * Math.sin((yy + warp) / (2.6 * s) + p * 11);
      const fine = fbm(n2, x / (18 * s), yy / (2.2 * s), 3);
      const tone = fbm(n3, x / (260 * s) + p * 7, yy / (90 * s), 4);
      let t = 0.35 + tone * 0.5 + grain * 0.12 + fine * 0.1;
      const stain = fbm(n3, x / (120 * s) + 40, y / (120 * s), 4);
      t = clamp(t - (stain > 0.62 ? (stain - 0.62) * 2.2 : 0), 0, 1);
      return [lerp(98, 176, t), lerp(62, 122, t), lerp(34, 74, t)];
    });
    const r = rng(5);
    ctx.fillStyle = 'rgba(28,16,8,0.9)';
    for (let k = 1; k < 3; k++) ctx.fillRect(0, k * plank - 2 * s, W, 4 * s);
    for (let i = 0; i < 380; i++) {
      const x = r() * W, y = r() * H, len = (8 + r() * 70) * s, a = (r() - 0.5) * 0.6;
      ctx.strokeStyle = `rgba(${r() < 0.5 ? '235,200,160' : '40,24,12'},${0.08 + r() * 0.18})`;
      ctx.lineWidth = (0.6 + r() * 1.2) * s;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke();
    }
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = r() < 0.75 ? `rgba(30,18,8,${0.25 + r() * 0.3})` : `rgba(255,${90 + r() * 60},20,${0.35 + r() * 0.3})`;
      ctx.beginPath(); ctx.arc(r() * W, r() * H, (3 + r() * 16) * s, 0, Math.PI * 2); ctx.fill();
    }
    return c;
  });
}

/** Perforated hardboard, one 200 mm tile with 8 x 8 holes. */
export function pegboardTexture() {
  return cached('pegboard', () => {
    const n = valueNoise(32);
    const { c, ctx } = paint(256, 256, (x, y) => {
      const t = 0.5 + (tile(n, x, y, 256, 13) - 0.5) * 0.5;
      return [lerp(96, 132, t), lerp(70, 98, t), lerp(44, 66, t)];
    });
    const step = 256 / 8;
    for (let j = 0; j < 8; j++) {
      for (let i = 0; i < 8; i++) {
        const cx = step * (i + 0.5), cy = step * (j + 0.5);
        ctx.fillStyle = 'rgba(255,230,200,0.10)'; ctx.beginPath(); ctx.arc(cx, cy + 0.8, 4.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#120c07'; ctx.beginPath(); ctx.arc(cx, cy, 3.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    return c;
  }, { repeat: true });
}

/** Green self-healing cutting mat with a printed 10 mm grid (600 x 450 mm). */
export function cuttingMatTexture() {
  return cached('mat', () => {
    const W = 1024, H = 768, n = valueNoise(51), mm = W / 600;
    const { c, ctx } = paint(W, H, (x, y) => {
      const t = 0.5 + (fbm(n, x / 50, y / 50, 4, 20) - 0.5) * 0.25;
      return [lerp(26, 40, t), lerp(58, 76, t), lerp(50, 64, t)];
    });
    for (let i = 0; i <= 600; i += 10) {
      const major = i % 50 === 0;
      ctx.fillStyle = major ? 'rgba(190,230,205,0.55)' : 'rgba(170,215,190,0.22)';
      const lw = major ? 2 : 1;
      ctx.fillRect(i * mm - lw / 2, 0, lw, H);
      if (i <= 450) ctx.fillRect(0, i * mm - lw / 2, W, lw);
    }
    ctx.fillStyle = 'rgba(205,240,215,0.75)';
    ctx.font = `${Math.round(5.5 * mm)}px Arial, sans-serif`;
    for (let i = 50; i < 600; i += 50) ctx.fillText(String(i / 10), i * mm + 4, 12 * mm);
    return c;
  });
}

/** 2 x 2 twill carbon weave. */
export function carbonTexture() {
  return cached('carbon', () => {
    const cell = 16;
    const { c } = paint(128, 128, (x, y) => {
      const i = Math.floor(x / cell), j = Math.floor(y / cell);
      const across = (i + j) % 4 < 2;
      const u = ((across ? x : y) % cell) / cell;
      const v = 18 + 26 * Math.sin(u * Math.PI) * (across ? 1 : 0.7);
      return [v, v, v + 2];
    });
    return c;
  }, { repeat: true });
}

/** Generic 2S hard-case battery label. */
export function batteryLabelTexture() {
  return cached('lipo', () => {
    const c = canvas(512, 128), ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    ctx.fillStyle = '#17191c'; ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#ff6a13'; ctx.fillRect(0, 75, 512, 18);
    ctx.fillStyle = '#f2efe8';
    ctx.font = 'bold 38px Arial, sans-serif'; ctx.fillText('5000mAh', 30, 55);
    ctx.font = '600 22px Arial, sans-serif'; ctx.fillText('7.4V  2S  HARD CASE', 235, 53);
    return c;
  });
}

/** Red shop rag. */
export function ragTexture() {
  return cached('rag', () => {
    const n = valueNoise(61), n2 = valueNoise(62);
    const { c } = paint(256, 256, (x, y) => {
      const weave = Math.sin(x * 1.7) * Math.sin(y * 1.7) * 0.08;
      const t = clamp(0.55 + (fbm(n, x / 25, y / 25, 4, 10) - 0.5) * 0.6 + weave, 0, 1);
      const dirt = fbm(n2, x / 35, y / 35, 4, 7);
      const d = dirt > 0.58 ? (dirt - 0.58) * 2.5 : 0;
      return [lerp(110, 190, t) * (1 - d), lerp(22, 40, t) * (1 - d * 0.7), lerp(20, 36, t) * (1 - d * 0.7)];
    });
    return c;
  });
}

/** Soft round sprite for dust motes. */
export function softDotTexture() {
  return cached('dot', () => {
    const c = canvas(64, 64), ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    return c;
  }, { srgb: false });
}
