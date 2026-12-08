// Shared materials. Each is created once and reused by every mesh that needs
// it, which keeps draw state changes and GPU memory down.
import * as THREE from 'three';
import * as TX from './textures.js';
import * as PT from './propTextures.js';

/** @typedef {'concrete' | 'brick' | 'steel' | 'colorbond' | 'steelDark' | 'timber' | 'plywood' | 'rubber' | 'plastic' | 'chrome'
 *   | 'steelTool' | 'galv' | 'bark' | 'leaves' | 'leavesLight' | 'soil' | 'glass' | 'fascia' | 'roof' | 'cone'
 *   | 'coneStripe' | 'brickLoose' | 'ball' | 'paintOrange' | 'black'
 *   | 'foliage' | 'gumLeaves' | 'grassTuft' | 'sand' | 'pavers' | 'zinc' | 'veggieSteel' | 'netting' | 'padding'
 *   | 'trampMat' | 'cardboard' | 'chair' | 'eskyBlue' | 'eskyWhite' | 'jerryRed' | 'binBody' | 'binRed' | 'binYellow'
 *   | 'binGreen' | 'leather' | 'lace' | 'soccer' | 'tennis' | 'bucketRed' | 'bucketBlue' | 'logEnd' | 'firewood' | 'alu'
 *   | 'boatPaint' | 'aluHull' | 'lemon' | 'bbqBody' | 'stainless' | 'gasBottle' | 'acUnit' | 'darkPlastic' | 'kennel' | 'mulch'
 *   | 'plantGreen' | 'tomato' | 'pipe' | 'wheelRim' | 'tyreWall'} MaterialKey */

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

      // foliage: shrubs and canopies carry their own colours per vertex
      case 'foliage': return std({ color: 0xffffff, vertexColors: true, roughness: 0.92 });
      case 'gumLeaves': return std({ map: PT.gumLeavesTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
      case 'grassTuft': return std({ color: 0xffffff, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });

      // ground and garden
      case 'sand': return std({ map: PT.sandTexture(Math.min(S, 512)), roughness: 1 });
      case 'pavers': return std({ map: PT.paverTexture(S), roughness: 0.9 });
      case 'mulch': return std({ color: 0x5a3e2a, roughness: 1 });
      case 'plantGreen': return std({ color: 0x4f8a3a, roughness: 0.8 });
      case 'tomato': return std({ color: 0xd8341e, roughness: 0.4 });
      case 'lemon': return std({ color: 0xf0cf2a, roughness: 0.5 });
      case 'veggieSteel': return std({ color: 0x8a9a7e, roughness: 0.45, metalness: 0.45, side: THREE.DoubleSide });
      case 'zinc': return std({ color: 0xb8bcb7, roughness: 0.42, metalness: 0.65 });
      case 'pipe': return std({ map: TX.concreteTexture(S), color: 0xc9c5bc, roughness: 0.95 });

      // backyard things
      case 'netting': return std({ map: PT.netTexture(), color: 0x1a1a1a, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
      case 'padding': return std({ color: 0x2b6fc2, roughness: 0.55 });
      case 'trampMat': return std({ color: 0x131315, roughness: 0.85 });
      case 'cardboard': return std({ map: PT.cardboardTexture(), roughness: 0.95 });
      case 'chair': return std({ color: 0xf0efea, roughness: 0.45 });
      case 'eskyBlue': return std({ color: 0x2d62b6, roughness: 0.4 });
      case 'eskyWhite': return std({ color: 0xf1f0eb, roughness: 0.45 });
      case 'jerryRed': return std({ color: 0xc52a1f, roughness: 0.42 });
      case 'binBody': return std({ color: 0x2a3a2e, roughness: 0.6 });
      case 'binRed': return std({ color: 0xc22e24, roughness: 0.5 });
      case 'binYellow': return std({ color: 0xe8b821, roughness: 0.5 });
      case 'binGreen': return std({ color: 0x3c8a35, roughness: 0.5 });
      case 'leather': return std({ color: 0xa3271c, roughness: 0.55 });
      case 'lace': return std({ color: 0xf2efe6, roughness: 0.7 });
      case 'soccer': return std({ map: PT.soccerTexture(), roughness: 0.5 });
      case 'tennis': return std({ color: 0xd2e637, roughness: 0.95 });
      case 'bucketRed': return std({ color: 0xd23a2a, roughness: 0.42 });
      case 'bucketBlue': return std({ color: 0x2c6bc0, roughness: 0.42 });
      case 'firewood': return std({ map: TX.timberTexture(S), color: 0x8b7158, roughness: 0.95 });
      case 'logEnd': return std({ color: 0xc89f72, roughness: 0.9 });
      case 'alu': return std({ color: 0xc6c9cb, roughness: 0.38, metalness: 0.75 });
      case 'aluHull': return std({ color: 0xc6c9cb, roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide });
      case 'boatPaint': return std({ color: 0x1f4f7a, roughness: 0.4, metalness: 0.3 });
      case 'bbqBody': return std({ color: 0x1d1e20, roughness: 0.38, metalness: 0.35 });
      case 'stainless': return std({ color: 0xc6c8ca, roughness: 0.28, metalness: 0.85 });
      case 'gasBottle': return std({ color: 0xe9e6dd, roughness: 0.4, metalness: 0.2 });
      case 'acUnit': return std({ color: 0xe7e3d8, roughness: 0.5 });
      case 'darkPlastic': return std({ color: 0x2c2d30, roughness: 0.6 });
      case 'kennel': return std({ map: TX.timberTexture(S), color: 0xd8c3a2, roughness: 0.8 });
      case 'wheelRim': return std({ color: 0x9fa3a6, roughness: 0.35, metalness: 0.8 });
      case 'tyreWall': return std({ color: 0x222223, roughness: 0.85 });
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
