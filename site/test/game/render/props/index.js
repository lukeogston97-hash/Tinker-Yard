// What every prop looks like: one builder per prop type in config/props/,
// grouped the same way. Each returns an Object3D with its origin on the ground
// at the placement point.
import { STRUCTURES } from './structures.js';
import { GARDEN } from './garden.js';
import { PLAY } from './play.js';
import { LOOSE } from './loose.js';

/**
 * @typedef {import('../materials.js').Materials} Materials
 * @typedef {{ materials: Materials, detail: 'low' | 'medium' | 'high' }} BuildContext
 * @typedef {(params: Record<string, any>, ctx: BuildContext) => import('three').Object3D} Builder
 */

/** @type {Record<string, Builder>} */
const BUILDERS = { ...STRUCTURES, ...GARDEN, ...PLAY, ...LOOSE };

/** @param {string} typeKey */
export const hasLook = (typeKey) => typeKey in BUILDERS;

/**
 * @param {string} typeKey
 * @param {Record<string, any>} params
 * @param {BuildContext} ctx
 */
export function buildProp(typeKey, params, ctx) {
  const builder = BUILDERS[typeKey];
  if (!builder) throw new Error(`No look for prop type "${typeKey}"`);
  return builder(params, ctx);
}
