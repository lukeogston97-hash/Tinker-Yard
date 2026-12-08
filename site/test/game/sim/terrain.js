// The yard's ground as a heightfield: gently bumpy lawn plus a dirt track with
// rollers, a table top, a banked berm and mounds. Built the same way everywhere
// from the yard config and a seed, so every player (and later the server)
// agrees on it.
import { valueNoise, fbm, smoothstep, clamp } from '../core/math.js';

const TAU = Math.PI * 2;

/**
 * @typedef {import('../config/yard.js').DirtFeature} DirtFeature
 * @typedef {{ x0: number, x1: number, z0: number, z1: number }} Rect
 * @typedef {{
 *   cols: number, rows: number, cell: number, sizeX: number, sizeZ: number,
 *   heights: Float32Array, dirt: Float32Array,
 *   heightAt: (x: number, z: number) => number,
 *   dirtAt: (x: number, z: number) => number,
 *   surfaceAt: (x: number, z: number) => string,
 * }} Terrain
 */

/**
 * A banked turn: a ring sector that rises towards its outside edge, then falls
 * away behind. Fades in and out at both ends of the arc.
 * @param {Extract<DirtFeature, { kind: 'berm' }>} f @param {number} x @param {number} z
 */
function bermHeight(f, x, z) {
  const dx = x - f.x, dz = z - f.z;
  const r = Math.hypot(dx, dz);
  const across = r - f.radius, hw = f.width / 2;
  if (across < -hw || across > hw + 0.6) return 0;
  const a = (((Math.atan2(dz, dx) - f.from) % TAU) + TAU) % TAU; // angle into the arc
  const inside = a <= f.sweep ? Math.min(a, f.sweep - a) * r : -Math.min(a - f.sweep, TAU - a) * r; // metres from the nearest end
  const rise = smoothstep(-hw, hw, across) * (1 - smoothstep(hw, hw + 0.6, across));
  return f.height * rise * smoothstep(-0.2, 0.9, inside);
}

/** Height contributed by one dirt feature at a world point. @param {DirtFeature} f @param {number} x @param {number} z */
function featureHeight(f, x, z) {
  if (f.kind === 'berm') return bermHeight(f, x, z);
  const c = Math.cos(f.yaw ?? 0), s = Math.sin(f.yaw ?? 0);
  const dx = x - f.x, dz = z - f.z;
  const u = dx * c - dz * s; // across the feature (local X)
  const v = dx * s + dz * c; // along the feature (local Z)
  const hw = f.width / 2, hl = f.length / 2;
  switch (f.kind) {
    case 'roller': {
      if (Math.abs(u) > hw) return 0;
      const across = Math.cos((u / hw) * (Math.PI / 2)) ** 2;
      return f.height * across * smoothstep(hl, hl - 0.5, Math.abs(v));
    }
    case 'table': {
      const ramp = Math.min(0.9, f.width * 0.45);
      return f.height * smoothstep(hw, hw - ramp, Math.abs(u)) * smoothstep(hl, hl - 0.45, Math.abs(v));
    }
    case 'mound':
    default: {
      const r2 = (u / hw) ** 2 + (v / hl) ** 2;
      return r2 >= 1 ? 0 : f.height * (1 - r2) ** 2;
    }
  }
}

/**
 * @param {typeof import('../config/yard.js').YARD.ground} ground
 * @param {Rect[]} flat areas that must stay level with the slabs (they sit on top)
 * @returns {Terrain}
 */
export function buildTerrain(ground, flat = []) {
  const [sizeX, sizeZ] = ground.size;
  const cell = ground.cell;
  const cols = Math.round(sizeX / cell);
  const rows = Math.round(sizeZ / cell);
  const noise = valueNoise(ground.seed);
  const edgeNoise = valueNoise(ground.seed + 1);
  const d = ground.dirt;

  /** 0..1 how much of the dirt patch this point is in. @param {number} x @param {number} z */
  const dirtWeight = (x, z) => {
    const inside = Math.min(x - d.x0, d.x1 - x, z - d.z0, d.z1 - z);
    const wobble = (fbm(edgeNoise, x * 0.6, z * 0.6, 3) - 0.5) * 2 * d.edgeNoise;
    return smoothstep(-0.25, 0.25, inside + wobble);
  };

  /** 1 inside a flat area, fading to 0 over 0.6 m. @param {number} x @param {number} z */
  const flatWeight = (x, z) => {
    let w = 0;
    for (const r of flat) {
      const out = Math.max(r.x0 - x, x - r.x1, r.z0 - z, z - r.z1, 0);
      w = Math.max(w, 1 - smoothstep(0, 0.6, out));
    }
    return w;
  };

  /** @param {number} x @param {number} z */
  const rawHeight = (x, z) => {
    const lawn = -ground.lawnBumps * fbm(noise, x * 0.32 + 50, z * 0.32 + 50, 4);
    const dw = dirtWeight(x, z);
    let h = lawn;
    if (dw > 0) {
      let dirt = -0.02 + (fbm(noise, x * 0.9, z * 0.9, 3) - 0.5) * 0.03;
      for (const f of d.features) dirt += featureHeight(f, x, z);
      h = lawn * (1 - dw) + dirt * dw;
    }
    return h * (1 - flatWeight(x, z));
  };

  // Rapier layout: (rows + 1) x (cols + 1) matrix, column-major; rows run along Z.
  const heights = new Float32Array((rows + 1) * (cols + 1));
  const dirt = new Float32Array((rows + 1) * (cols + 1));
  for (let j = 0; j <= cols; j++) {
    const x = -sizeX / 2 + j * cell;
    for (let i = 0; i <= rows; i++) {
      const z = -sizeZ / 2 + i * cell;
      heights[i + j * (rows + 1)] = rawHeight(x, z);
      dirt[i + j * (rows + 1)] = dirtWeight(x, z);
    }
  }

  /** Bilinear sample of a grid. @param {Float32Array} grid @param {number} x @param {number} z */
  const sample = (grid, x, z) => {
    const fx = clamp((x + sizeX / 2) / cell, 0, cols - 1e-6);
    const fz = clamp((z + sizeZ / 2) / cell, 0, rows - 1e-6);
    const j = Math.floor(fx), i = Math.floor(fz);
    const tx = fx - j, tz = fz - i;
    const at = (/** @type {number} */ ii, /** @type {number} */ jj) => grid[ii + jj * (rows + 1)];
    const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), e = at(i + 1, j + 1);
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + e) * tx * tz;
  };

  return {
    cols, rows, cell, sizeX, sizeZ, heights, dirt,
    heightAt: (x, z) => sample(heights, x, z),
    dirtAt: (x, z) => sample(dirt, x, z),
    surfaceAt: (x, z) => (sample(dirt, x, z) > 0.5 ? 'dirt' : 'grass'),
  };
}
