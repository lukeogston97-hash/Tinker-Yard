// Shape helpers and types for prop physics. Shapes are plain data (no engine
// objects), so the same definitions run in the browser and on the yard server.
// Local frame: Y up, origin on the ground at the middle of the footprint.

/**
 * @typedef {[number, number, number]} Vec3
 * @typedef {{ pos?: Vec3, rot?: Vec3, surface?: string }} ShapeExtras
 *   rot is Euler XYZ in radians; surface overrides the prop's surface for this shape
 * @typedef {(
 *   { kind: 'box', half: Vec3 } |
 *   { kind: 'cylinder', radius: number, halfHeight: number } |
 *   { kind: 'cone', radius: number, halfHeight: number } |
 *   { kind: 'capsule', radius: number, halfHeight: number } |
 *   { kind: 'ball', radius: number } |
 *   { kind: 'hull', points: number[] }
 * ) & ShapeExtras} Shape
 *
 * @typedef {object} PropType
 * @property {string} label what players call it
 * @property {string} surface what the tyres feel when driving on it (config/surfaces.js)
 * @property {boolean} [dynamic] moved by physics; otherwise fixed in place
 * @property {number} [mass] kilograms, for loose props
 * @property {number} [friction]
 * @property {number} [restitution] bounciness, 0 to 1
 * @property {[number, number]} [damping] linear and angular damping for loose props
 * @property {(params: Record<string, any>) => [number, number]} [footprint] the lawn is levelled under this [width, depth]
 * @property {(params: Record<string, any>) => Shape[]} shapes
 */

/** Box sitting on the ground unless pos says otherwise. @param {number} w @param {number} h @param {number} d @param {Vec3} [pos] @param {Vec3} [rot] @returns {Shape} */
export const box = (w, h, d, pos = [0, h / 2, 0], rot) => ({ kind: 'box', half: [w / 2, h / 2, d / 2], pos, rot });

/** Upright cylinder (axis Y) standing on the ground unless pos says otherwise. @param {number} radius @param {number} height @param {Vec3} [pos] @param {Vec3} [rot] @returns {Shape} */
export const cylinder = (radius, height, pos = [0, height / 2, 0], rot) => ({ kind: 'cylinder', radius, halfHeight: height / 2, pos, rot });

/** @param {number} radius @param {Vec3} [pos] @returns {Shape} */
export const ball = (radius, pos = [0, radius, 0]) => ({ kind: 'ball', radius, pos });

/** Capsule along Y: `length` is the straight part between the two round ends. @param {number} radius @param {number} length @param {Vec3} [pos] @param {Vec3} [rot] @returns {Shape} */
export const capsule = (radius, length, pos = [0, radius + length / 2, 0], rot) => ({ kind: 'capsule', radius, halfHeight: length / 2, pos, rot });

/** Convex hull of points given as [x, y, z] triples. @param {number[][]} points @returns {Shape} */
export const hull = (points) => ({ kind: 'hull', points: points.flat() });

/** Ring of points around the Y axis at height y. @param {number} r @param {number} y @param {number} [n] */
export const ring = (r, y, n = 12) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, y, Math.sin((i / n) * Math.PI * 2) * r]);

/** Gives a shape its own surface (e.g. the sand inside a sandpit frame). @param {Shape} shape @param {string} surface @returns {Shape} */
export const withSurface = (shape, surface) => ({ ...shape, surface });
