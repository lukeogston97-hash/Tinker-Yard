// Thin wrapper around the Rapier world: turns our engine-agnostic shape data
// into colliders and remembers which surface every collider is made of.
import { quatFromYaw, quatFromEuler, quatMultiply, rotate } from '../core/quat.js';
import { DEFAULT_SURFACE } from '../config/surfaces.js';
import { GRAVITY } from '../config/vehicles.js';

/**
 * @typedef {typeof import('@dimforge/rapier3d-compat').default} Rapier
 * @typedef {import('@dimforge/rapier3d-compat').World} RWorld
 * @typedef {import('@dimforge/rapier3d-compat').RigidBody} RBody
 * @typedef {import('@dimforge/rapier3d-compat').Collider} RCollider
 * @typedef {import('../config/props.js').Shape} Shape
 * @typedef {import('./terrain.js').Terrain} Terrain
 * @typedef {{ pos: [number, number, number], yaw?: number }} Transform
 * @typedef {{ dynamic?: boolean, mass?: number, friction?: number, restitution?: number, surface?: string }} BodyOptions
 */

export class PhysicsWorld {
  /**
   * @param {Rapier} R the initialised Rapier module
   * @param {number} timestep seconds per step
   */
  constructor(R, timestep) {
    this.R = R;
    /** @type {RWorld} */
    this.world = new R.World({ x: 0, y: -GRAVITY, z: 0 });
    this.world.timestep = timestep;
    /** @type {Map<number, string | ((x: number, z: number) => string)>} collider handle -> surface */
    this.surfaces = new Map();
  }

  /** @param {Terrain} terrain */
  addTerrain(terrain) {
    const R = this.R;
    const desc = R.ColliderDesc.heightfield(
      terrain.rows, terrain.cols, terrain.heights,
      { x: terrain.sizeX, y: 1, z: terrain.sizeZ },
      R.HeightFieldFlags.FIX_INTERNAL_EDGES,
    ).setFriction(0.9);
    const collider = this.world.createCollider(desc);
    this.surfaces.set(collider.handle, terrain.surfaceAt);
    return collider;
  }

  /**
   * Builds one rigid body (fixed or dynamic) from a list of shapes.
   * @param {Shape[]} shapes in the body's local frame
   * @param {Transform} transform
   * @param {BodyOptions} [options]
   */
  addBody(shapes, transform, options = {}) {
    const R = this.R;
    const rotation = quatFromYaw(transform.yaw ?? 0);
    const [x, y, z] = transform.pos;
    const bodyDesc = options.dynamic
      ? R.RigidBodyDesc.dynamic().setLinearDamping(0.15).setAngularDamping(0.3)
      : R.RigidBodyDesc.fixed();
    const body = this.world.createRigidBody(bodyDesc.setTranslation(x, y, z).setRotation(rotation));
    const massEach = options.dynamic && options.mass ? options.mass / shapes.length : 0;
    /** @type {RCollider[]} */
    const colliders = [];
    for (const shape of shapes) {
      const desc = this.#colliderDesc(shape);
      if (!desc) continue;
      desc.setFriction(options.friction ?? 0.7).setRestitution(options.restitution ?? 0.1);
      if (massEach) desc.setMass(massEach);
      const collider = this.world.createCollider(desc, body);
      this.surfaces.set(collider.handle, options.surface ?? DEFAULT_SURFACE);
      colliders.push(collider);
    }
    return { body, colliders };
  }

  /** Removes a body and its colliders. @param {RBody} body */
  removeBody(body) {
    for (let i = 0; i < body.numColliders(); i++) this.surfaces.delete(body.collider(i).handle);
    this.world.removeRigidBody(body);
  }

  /** @param {Shape} shape */
  #colliderDesc(shape) {
    const R = this.R;
    let desc;
    switch (shape.kind) {
      case 'box': desc = R.ColliderDesc.cuboid(...shape.half); break;
      case 'cylinder': desc = R.ColliderDesc.cylinder(shape.halfHeight, shape.radius); break;
      case 'cone': desc = R.ColliderDesc.cone(shape.halfHeight, shape.radius); break;
      case 'ball': desc = R.ColliderDesc.ball(shape.radius); break;
      case 'hull': desc = R.ColliderDesc.convexHull(new Float32Array(shape.points)); break;
      default: return null;
    }
    if (!desc) return null;
    if (shape.pos) desc.setTranslation(...shape.pos);
    if (shape.rot) desc.setRotation(quatFromEuler(...shape.rot));
    return desc;
  }

  /**
   * Surface name under a point on a collider.
   * @param {RCollider | null} collider @param {{ x: number, z: number }} point
   */
  surfaceAt(collider, point) {
    if (!collider) return DEFAULT_SURFACE;
    const s = this.surfaces.get(collider.handle);
    if (typeof s === 'function') return s(point.x, point.z);
    return s ?? DEFAULT_SURFACE;
  }

  /**
   * Nearest hit along a ray, ignoring one body (usually the vehicle casting it).
   * @param {{ x: number, y: number, z: number }} origin
   * @param {{ x: number, y: number, z: number }} dir unit vector
   * @param {number} maxDistance
   * @param {RBody} [exclude]
   * @param {boolean} [staticOnly]
   * @returns {number | null} distance to the hit
   */
  castRay(origin, dir, maxDistance, exclude, staticOnly = false) {
    const ray = new this.R.Ray(origin, dir);
    const flags = staticOnly ? this.R.QueryFilterFlags.EXCLUDE_DYNAMIC : undefined;
    const hit = this.world.castRay(ray, maxDistance, true, flags, undefined, undefined, exclude);
    return hit ? hit.timeOfImpact : null;
  }

  step() {
    this.world.step();
  }

  /** Composes a local placement with a parent transform. @param {Transform} parent @param {Transform} local @returns {Transform} */
  static compose(parent, local) {
    const q = quatFromYaw(parent.yaw ?? 0);
    const p = rotate(q, { x: local.pos[0], y: local.pos[1], z: local.pos[2] });
    const yaw = quatMultiply(q, quatFromYaw(local.yaw ?? 0));
    return {
      pos: [parent.pos[0] + p.x, parent.pos[1] + p.y, parent.pos[2] + p.z],
      yaw: 2 * Math.atan2(yaw.y, yaw.w),
    };
  }
}
