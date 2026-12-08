// Every kind of prop that can be placed in a yard: its physics, by category.
// Each has a matching look in render/props/. To add a prop: give it shapes
// here, a builder there, then place it in config/yard.js.
import { STRUCTURES, SHED } from './structures.js';
import { GARDEN } from './garden.js';
import { PLAY } from './play.js';
import { LOOSE } from './loose.js';

/** @typedef {import('./shapes.js').PropType} PropType @typedef {import('./shapes.js').Shape} Shape */

export { SHED };

/** @type {Record<string, PropType>} */
export const PROP_TYPES = { ...STRUCTURES, ...GARDEN, ...PLAY, ...LOOSE };
