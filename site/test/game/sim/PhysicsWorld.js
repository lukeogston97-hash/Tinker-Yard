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
 * @typedef {import('../config/props/index.js').Shape} Shape
 * @typedef {import('./terrain.js').Terrain} Terrain
 * @typedef {{ pos: [number, number, number], yaw?: number }} Transform
 * @typedef {{ dynamic?: boolean, mass?: number, friction?: number, restitution?: number, surface?: string,
 *             damping?: [number, number] }} BodyOptions
 * @typedef {{
 *   x: number, y: number, z: number,
 *   impulse: number,
 *   a: string | null, b: string | null,
 *   surfaceA: string, surfaceB: string,
 * }} Impact a knock between two colliders: where (world metres), how hard (newton seconds),
 *   who (vehicle or prop ids, null for the ground and fixed things) and what they're made of
 */

/**
 * Force (newtons) that counts as a knock for something this heavy: a few times
 * its own weight, so resting and rolling never count but a bump does.
 * @param {number} mass kg
 */
export const knockThreshold = (mass) => Math.max(15, mass * GRAVITY * 5);

/** One knock per pair of colliders in this long, however much they rattle. */
const KNOCK_COOLDOWN = 0.1;
/** A pair already touching only knocks again if the force jumps by this much. */
const KNOCK_JUMP = 1.8;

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
    /** @type {Map<number, string>} collider handle -> id of the vehicle or prop it belongs to */
    this.owners = new Map();
    this.events = new R.EventQueue(true);
    /** @type {Map<string, { step: number, force: number, knocked: number }>} pairs pressing together */
    this.contacts = new Map();
    this.steps = 0;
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
    const [linear, angular] = options.damping ?? [0.15, 0.3];
    const bodyDesc = options.dynamic
      ? R.RigidBodyDesc.dynamic().setLinearDamping(linear).setAngularDamping(angular)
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
      this.surfaces.set(collider.handle, shape.surface ?? options.surface ?? DEFAULT_SURFACE);
      colliders.push(collider);
    }
    return { body, colliders };
  }

  /** Removes a body and its colliders. @param {RBody} body */
  removeBody(body) {
    for (let i = 0; i < body.numColliders(); i++) {
      this.surfaces.delete(body.collider(i).handle);
      this.owners.delete(body.collider(i).handle);
    }
    this.world.removeRigidBody(body);
  }

  /**
   * Reports knocks on this collider harder than `threshold` newtons (see drainImpacts).
   * @param {RCollider} collider @param {string} owner id of its vehicle or prop @param {number} threshold
   */
  watch(collider, owner, threshold) {
    collider.setActiveEvents(this.R.ActiveEvents.CONTACT_FORCE_EVENTS);
    collider.setContactForceEventThreshold(threshold);
    this.owners.set(collider.handle, owner);
  }

  /**
   * Hands over the knocks from the last step: contacts that start or jump hard,
   * not ones that just stay pressed (a buggy parked against a wall).
   * @param {(impact: Impact) => void} report
   */
  drainImpacts(report) {
    const dt = this.world.timestep;
    const step = this.steps;
    const cooldown = Math.round(KNOCK_COOLDOWN / dt);
    this.events.drainContactForceEvents((e) => {
      const h1 = e.collider1(), h2 = e.collider2();
      const force = e.totalForceMagnitude();
      const key = h1 < h2 ? `${h1}:${h2}` : `${h2}:${h1}`;
      let pair = this.contacts.get(key);
      const knock = !pair || pair.step < step - 1 || force > pair.force * KNOCK_JUMP;
      if (!pair) this.contacts.set(key, (pair = { step, force, knocked: -Infinity }));
      pair.step = step;
      pair.force = force;
      if (!knock || step - pair.knocked < cooldown) return;
      pair.knocked = step;
      const c1 = this.world.getCollider(h1), c2 = this.world.getCollider(h2);
      if (!c1 || !c2) return;
      /** @type {{ x: number, y: number, z: number } | null} */
      let point = null;
      this.world.contactPair(c1, c2, (manifold) => {
        if (!point && manifold.numSolverContacts() > 0) point = manifold.solverContactPoint(0);
      });
      const at = point ?? (this.owners.has(h1) ? c1 : c2).translation();
      report({
        x: at.x, y: at.y, z: at.z,
        impulse: force * dt,
        a: this.owners.get(h1) ?? null, b: this.owners.get(h2) ?? null,
        surfaceA: this.surfaceAt(c1, at), surfaceB: this.surfaceAt(c2, at),
      });
    });
    if (step % 240 === 0) for (const [key, pair] of this.contacts) if (pair.step < step - 240) this.contacts.delete(key);
  }

  /** @param {Shape} shape */
  #colliderDesc(shape) {
    const R = this.R;
    let desc;
    switch (shape.kind) {
      case 'box': desc = R.ColliderDesc.cuboid(...shape.half); break;
      case 'cylinder': desc = R.ColliderDesc.cylinder(shape.halfHeight, shape.radius); break;
      case 'cone': desc = R.ColliderDesc.cone(shape.halfHeight, shape.radius); break;
      case 'capsule': desc = R.ColliderDesc.capsule(shape.halfHeight, shape.radius); break;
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
    this.world.step(this.events);
    this.steps++;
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
