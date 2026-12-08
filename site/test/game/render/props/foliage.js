// Shrubs, canopies and leaf sprays, shared by the garden props and the trees
// over the fence. Leaves carry their colour per vertex, so every bush in the
// yard shares one material and draws together.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { valueNoise, rng, smoothstep } from '../../core/math.js';

/** Greens for bushes and trees, picked per blob. */
const PALETTES = {
  bush: [0x3f6a2c, 0x4d7a33, 0x56823a, 0x355e27],
  hedge: [0x2f5a24, 0x3a6a2b, 0x447530],
  citrus: [0x2b5220, 0x33602a],
  gum: [0x6f8a58, 0x7d9663, 0x627d4e],
  distant: [0x4a6b38, 0x587a42, 0x3e5e31],
};

/** @typedef {keyof typeof PALETTES} Palette */

/** @type {Map<string, THREE.BufferGeometry>} */
const cache = new Map();

/**
 * A lumpy, organic blob of radius about 1, coloured darker underneath and
 * lighter on top. Deterministic for a given seed, and cached.
 * @param {number} seed @param {Palette} [palette] @param {number} [detail] smoothness (icosahedron subdivisions)
 */
export function foliageBlob(seed, palette = 'bush', detail = 3) {
  const key = `${palette}:${seed % 8}:${detail}`;
  let g = cache.get(key);
  if (g) return g;
  const n = valueNoise(1000 + (seed % 8)), r = rng(2000 + (seed % 8));
  const base = new THREE.Color(PALETTES[palette][(seed % 8) % PALETTES[palette].length]);
  const lumps = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) =>
    ((n(x * 2.3 + 3, y * 2.3) + n(y * 2.3 + 7, z * 2.3) + n(z * 2.3, x * 2.3 + 11)) / 3) * 0.7
    + ((n(x * 5 + 1, y * 5) + n(y * 5 + 4, z * 5) + n(z * 5, x * 5 + 9)) / 3) * 0.3;
  const ico = new THREE.IcosahedronGeometry(1, detail);
  ico.deleteAttribute('uv');
  ico.deleteAttribute('normal');
  g = mergeVertices(ico); // shared vertices: smooth shading and no cracks when displaced
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const bump = lumps(x, y, z);
    const k = 0.74 + bump * 0.5 + (r() - 0.5) * 0.03;
    p.setXYZ(i, x * k, y * k, z * k);
    const light = (0.5 + 0.5 * smoothstep(-0.9, 0.9, y)) * (0.8 + bump * 0.35);
    c.copy(base).multiplyScalar(light);
    c.offsetHSL(0, 0, (bump - 0.5) * 0.04 + (y > 0.6 ? 0.03 : 0));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  cache.set(key, g);
  return g;
}

/**
 * A spray of leaves made of three crossed cards, about `size` across, hanging
 * slightly. Positioned at `at`. Returned as a plain geometry to merge.
 * @param {THREE.Vector3} at @param {number} size @param {() => number} r random source
 */
export function leafSpray(at, size, r) {
  const parts = [];
  for (let k = 0; k < 3; k++) {
    const card = new THREE.PlaneGeometry(size, size * 0.85);
    card.rotateX(-0.35 - r() * 0.3); // droop
    card.rotateY((k / 3) * Math.PI + r() * 0.5);
    card.translate(at.x, at.y, at.z);
    parts.push(card);
  }
  return parts;
}
