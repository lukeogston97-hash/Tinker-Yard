// Shared materials. Each is created once and reused by every mesh that needs
// it, which keeps draw state changes and GPU memory down.
import * as THREE from 'three';
import * as TX from './textures.js';

/** @typedef {'concrete' | 'brick' | 'steel' | 'colorbond' | 'steelDark' | 'timber' | 'plywood' | 'rubber' | 'plastic' | 'chrome'
 *   | 'steelTool' | 'galv' | 'bark' | 'leaves' | 'leavesLight' | 'soil' | 'glass' | 'fascia' | 'roof' | 'cone'
 *   | 'coneStripe' | 'brickLoose' | 'ball' | 'paintOrange' | 'black'} MaterialKey */

export class Materials {
  /** @param {number} textureSize pixels per procedural texture */
  constructor(textureSize) {
    this.size = textureSize;
    /** @type {Map<string, THREE.Material>} */
    this.cache = new Map();
  }

  /** @param {MaterialKey} key @returns {THREE.MeshStandardMaterial} */
  get(key) {
    let m = this.cache.get(key);
    if (!m) {
      m = this.#create(key);
      this.cache.set(key, m);
    }
    return /** @type {THREE.MeshStandardMaterial} */ (m);
  }

  /** @param {MaterialKey} key */
  #create(key) {
    const S = this.size;
    const std = (/** @type {THREE.MeshStandardMaterialParameters} */ p) => new THREE.MeshStandardMaterial(p);
    switch (key) {
      case 'concrete': return std({ map: TX.concreteTexture(S), roughness: 0.92 });
      case 'brick': return std({ map: TX.brickTexture(S), roughness: 0.88 });
      case 'steel': return std({ color: 0x8b8e86, map: TX.steelTexture(), roughness: 0.5, metalness: 0.35 });
      case 'colorbond': return std({ color: 0x8b8e86, map: TX.steelTexture(), roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }); // fence sheets, seen from both sides
      case 'steelDark': return std({ color: 0x3a3d40, roughness: 0.45, metalness: 0.8 });
      case 'timber': return std({ map: TX.timberTexture(S), roughness: 0.75 });
      case 'plywood': return std({ map: TX.plywoodTexture(S), roughness: 0.7 });
      case 'rubber': return std({ color: 0x1b1b1b, roughness: 0.9 });
      case 'plastic': return std({ color: 0x1a1b1e, roughness: 0.55 });
      case 'black': return std({ color: 0x111214, roughness: 0.6 });
      case 'chrome': return std({ color: 0xe8e8e8, roughness: 0.08, metalness: 1 });
      case 'steelTool': return std({ color: 0xc4c8cd, roughness: 0.28, metalness: 1 });
      case 'galv': return std({ color: 0xa9adb0, roughness: 0.4, metalness: 0.9 });
      case 'bark': return std({ color: 0xb8ab97, roughness: 0.85 });
      case 'leaves': return std({ color: 0x4d6a33, roughness: 0.85 });
      case 'leavesLight': return std({ color: 0x6b8a44, roughness: 0.85 });
      case 'soil': return std({ color: 0x3d2a1c, roughness: 0.95 });
      case 'glass': return new THREE.MeshPhysicalMaterial({ color: 0x1a2630, roughness: 0.05, metalness: 0.1, clearcoat: 1, envMapIntensity: 1.4 });
      case 'fascia': return std({ color: 0xe9e5dc, roughness: 0.6 });
      case 'roof': return std({ color: 0x5b5f5c, roughness: 0.55, metalness: 0.4 });
      case 'cone': return std({ color: 0xff6a13, roughness: 0.5 });
      case 'coneStripe': return std({ color: 0xf2f0ea, roughness: 0.5 });
      case 'brickLoose': return std({ color: 0xa9553a, roughness: 0.9 });
      case 'ball': return std({ color: 0xc23b22, roughness: 0.55 });
      case 'paintOrange': return new THREE.MeshPhysicalMaterial({ color: 0xff6a13, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 });
      default: throw new Error(`Unknown material "${key}"`);
    }
  }

  /**
   * The lawn and the dirt patch in one material: blends two tiling textures
   * by a per-vertex 'dirt' weight and samples them in world space.
   */
  ground() {
    let m = this.cache.get('ground');
    if (m) return m;
    const lawn = TX.lawnTexture(this.size), dirt = TX.dirtTexture(this.size);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.lawnMap = { value: lawn };
      shader.uniforms.dirtMap = { value: dirt };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float dirt;\nvarying float vDirt;\nvarying vec2 vGroundUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvDirt = dirt;\nvGroundUv = position.xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D lawnMap;\nuniform sampler2D dirtMap;\nvarying float vDirt;\nvarying vec2 vGroundUv;')
        .replace('#include <map_fragment>', `
          vec3 lawnA = texture2D(lawnMap, vGroundUv * 0.5).rgb;
          vec3 lawnB = texture2D(lawnMap, vGroundUv * 0.093 + 0.37).rgb;
          vec3 dirtA = texture2D(dirtMap, vGroundUv * 0.55).rgb;
          vec3 dirtB = texture2D(dirtMap, vGroundUv * 0.11 + 0.6).rgb;
          vec3 lawnC = lawnA * mix(0.82, 1.18, clamp(lawnB.g * 2.2 - 0.3, 0.0, 1.0));
          vec3 dirtC = dirtA * mix(0.85, 1.12, clamp(dirtB.r * 1.8 - 0.2, 0.0, 1.0));
          diffuseColor.rgb *= mix(lawnC, dirtC, smoothstep(0.35, 0.65, vDirt));
        `);
    };
    mat.customProgramCacheKey = () => 'tinkeryard-ground';
    this.cache.set('ground', mat);
    return mat;
  }
}

/**
 * Scales a BoxGeometry's UVs so textures repeat every `tile` metres instead of
 * stretching across each face.
 * @param {THREE.BufferGeometry} geo @param {number} w @param {number} h @param {number} d @param {number} tile
 */
export function boxUVsInMetres(geo, w, h, d, tile) {
  const uv = geo.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  const perFace = uv.count / 6;
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < perFace; i++) {
      const k = f * perFace + i;
      uv.setXY(k, (uv.getX(k) * faces[f][0]) / tile, (uv.getY(k) * faces[f][1]) / tile);
    }
  }
  uv.needsUpdate = true;
  return geo;
}
