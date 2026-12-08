// Small numeric helpers shared by the simulation and the renderer.

/** @param {number} v @param {number} lo @param {number} hi */
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** @param {number} a @param {number} b @param {number} t */
export const lerp = (a, b, t) => a + (b - a) * t;

/** @param {number} e0 @param {number} e1 @param {number} x */
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Frame-rate independent exponential smoothing towards a target.
 * @param {number} current @param {number} target
 * @param {number} rate how quickly to close the gap (per second)
 * @param {number} dt seconds
 */
export const damp = (current, target, rate, dt) => lerp(current, target, 1 - Math.exp(-rate * dt));

/**
 * Move towards a target by at most maxDelta.
 * @param {number} current @param {number} target @param {number} maxDelta
 */
export function approach(current, target, maxDelta) {
  const d = target - current;
  return Math.abs(d) <= maxDelta ? target : current + Math.sign(d) * maxDelta;
}

/** Deterministic pseudo random generator (mulberry32). @param {number} seed */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tileable 2D value noise, deterministic for a seed. Returns 0..1.
 * @param {number} seed
 * @returns {(x: number, y: number, periodX?: number, periodY?: number) => number}
 */
export function valueNoise(seed) {
  const r = rng(seed);
  const perm = new Uint8Array(512);
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) vals[i] = r();
  const fade = (/** @type {number} */ t) => t * t * (3 - 2 * t);
  const hash = (/** @type {number} */ a, /** @type {number} */ b) => vals[perm[perm[a & 255] + (b & 255)]];
  return (x, y, periodX = 256, periodY = periodX) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const x0 = ((xi % periodX) + periodX) % periodX, y0 = ((yi % periodY) + periodY) % periodY;
    const x1 = (x0 + 1) % periodX, y1 = (y0 + 1) % periodY;
    const a = hash(x0, y0), b = hash(x1, y0), c = hash(x0, y1), d = hash(x1, y1);
    const u = fade(xf), v = fade(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

/**
 * Fractal sum of value noise, normalised to 0..1. With integer periods the
 * result tiles seamlessly every periodX by periodY units.
 * @param {(x: number, y: number, periodX?: number, periodY?: number) => number} noise
 * @param {number} x @param {number} y @param {number} [octaves]
 * @param {number} [periodX] @param {number} [periodY]
 */
export function fbm(noise, x, y, octaves = 4, periodX = 256, periodY = periodX) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x * freq, y * freq, periodX * freq, periodY * freq);
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}
