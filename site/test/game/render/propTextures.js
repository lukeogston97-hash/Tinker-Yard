// Procedural textures for the yard's props: drawn on canvases at load time, so
// there are no image files to download and the detail follows the graphics setting.
import { cached, canvas, paint, tile } from './textures.js';
import { valueNoise, rng, clamp, lerp } from '../core/math.js';

/** Clean play sand, tiles every metre. @param {number} size */
export function sandTexture(size) {
  return cached(`sand${size}`, () => {
    const n = valueNoise(91), n2 = valueNoise(92);
    const { c } = paint(size, size, (x, y) => {
      const t = clamp(0.5 + (tile(n, x, y, size, 6) - 0.5) * 0.6 + (tile(n2, x, y, size, 200, 200, 2) - 0.5) * 0.5, 0, 1);
      return [lerp(196, 232, t), lerp(170, 206, t), lerp(122, 156, t)];
    });
    return c;
  }, { repeat: true });
}

/** Grey concrete pavers, 400 mm square with sand joints, tiles every 1.2 m. @param {number} size */
export function paverTexture(size) {
  return cached(`pavers${size}`, () => {
    const n = valueNoise(93), cells = 3, cell = size / cells, joint = Math.max(2, size / 200);
    const r = rng(94);
    const shades = Array.from({ length: cells * cells }, () => 0.88 + r() * 0.2);
    const { c } = paint(size, size, (x, y) => {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
      const inJoint = x % cell < joint || y % cell < joint;
      const grain = tile(n, x, y, size, 60, 60, 2);
      if (inJoint) return [150 + grain * 30, 140 + grain * 26, 118 + grain * 20];
      const k = shades[cy * cells + cx] * (0.9 + grain * 0.2);
      return [168 * k, 164 * k, 156 * k];
    });
    return c;
  }, { repeat: true });
}

/** Black trampoline safety net, diamond mesh with see-through holes. */
export function netTexture() {
  return cached('net', () => {
    const size = 256, c = canvas(size, size);
    const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(20,20,20,1)';
    ctx.lineWidth = 3;
    const step = size / 8;
    for (let i = -8; i <= 16; i++) {
      ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step + size, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i * step, size); ctx.lineTo(i * step + size, 0); ctx.stroke();
    }
    return c;
  }, { repeat: true });
}

/** Kraft cardboard with a strip of packing tape across the top. */
export function cardboardTexture() {
  return cached('cardboard', () => {
    const size = 256, n = valueNoise(95);
    const { c, ctx } = paint(size, size, (x, y) => {
      const flute = 0.5 + 0.5 * Math.sin((y / size) * Math.PI * 60);
      const t = clamp(0.5 + (tile(n, x, y, size, 8) - 0.5) * 0.5 + flute * 0.05, 0, 1);
      return [lerp(160, 198, t), lerp(118, 150, t), lerp(74, 98, t)];
    });
    ctx.fillStyle = 'rgba(214,190,140,0.55)';
    ctx.fillRect(0, size * 0.42, size, size * 0.16);
    ctx.strokeStyle = 'rgba(120,90,55,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, size - 12, size - 12);
    return c;
  });
}

/** Classic black and white soccer ball panels, wrapped as an equirectangular map. */
export function soccerTexture() {
  return cached('soccer', () => {
    const w = 512, h = 256;
    // pentagon centres: the 12 vertices of an icosahedron
    const t = (1 + Math.sqrt(5)) / 2;
    const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
      .map(([x, y, z]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; });
    const { c } = paint(w, h, (px, py) => {
      const lon = (px / w) * Math.PI * 2, lat = (py / h) * Math.PI;
      const d = [Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)];
      let best = -1, second = -1;
      for (const p of v) {
        const dot = d[0] * p[0] + d[1] * p[1] + d[2] * p[2];
        if (dot > best) { second = best; best = dot; } else if (dot > second) second = dot;
      }
      if (best > 0.93) return [24, 24, 26]; // black pentagon
      const seam = best - second < 0.012 ? 0.75 : 1;
      return [236 * seam, 236 * seam, 230 * seam];
    });
    return c;
  });
}

/** A spray of narrow gum leaves on a transparent background, for leaf cards. */
export function gumLeavesTexture() {
  return cached('gumLeaves', () => {
    const size = 256, c = canvas(size, size);
    const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    ctx.clearRect(0, 0, size, size);
    const r = rng(96);
    for (let i = 0; i < 46; i++) {
      const x = size * (0.15 + r() * 0.7), y = size * (0.12 + r() * 0.76);
      const a = r() * Math.PI * 2, len = size * (0.1 + r() * 0.08), wid = len * 0.18;
      const g = 95 + r() * 50;
      ctx.fillStyle = `rgb(${Math.round(g * 0.62)},${Math.round(g)},${Math.round(g * 0.55)})`;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
      ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    return c;
  }, { repeat: false });
}
