// Graphics presets. 'auto' in Settings picks one from the device.

/**
 * @typedef {{
 *   label: string,
 *   pixelRatioCap: number,
 *   antialias: boolean,
 *   shadows: boolean,
 *   shadowMapSize: number,
 *   shadowRange: number,
 *   bloom: boolean,
 *   ao: boolean,
 *   dof: boolean,
 *   textureSize: number,
 *   anisotropy: number,
 *   particles: number,
 * }} QualityPreset
 *   particles: most dust specks alive at once
 */

/** @type {Record<'low' | 'medium' | 'high', QualityPreset>} */
export const QUALITY_PRESETS = {
  low: {
    label: 'Low', pixelRatioCap: 1, antialias: false, shadows: false, shadowMapSize: 512, shadowRange: 6,
    bloom: false, ao: false, dof: false, textureSize: 512, anisotropy: 2, particles: 160,
  },
  medium: {
    label: 'Medium', pixelRatioCap: 1.5, antialias: true, shadows: true, shadowMapSize: 1024, shadowRange: 8,
    bloom: true, ao: false, dof: false, textureSize: 1024, anisotropy: 4, particles: 450,
  },
  high: {
    label: 'High', pixelRatioCap: 2, antialias: true, shadows: true, shadowMapSize: 2048, shadowRange: 11,
    bloom: true, ao: true, dof: true, textureSize: 1024, anisotropy: 8, particles: 900,
  },
};

/**
 * @param {import('../core/Settings.js').QualitySetting} setting
 * @param {'low' | 'medium' | 'high'} recommended
 * @returns {'low' | 'medium' | 'high'}
 */
export function resolveQuality(setting, recommended) {
  return setting === 'auto' ? recommended : setting;
}
