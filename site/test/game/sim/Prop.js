// A loose object in the yard that the physics moves around (cones, bricks,
// balls, bins, boxes). Asleep while still, so dozens cost next to nothing.
import { knockThreshold } from './PhysicsWorld.js';

/**
 * @typedef {import('./PhysicsWorld.js').PhysicsWorld} PhysicsWorld
 * @typedef {import('../config/props/index.js').PropType} PropType
 * @typedef {{ id: string, type: string, p: number[], q: number[], v: number[], w: number[] }} PropSnapshot
 */

export class Prop {
  /**
   * @param {PhysicsWorld} physics
   * @param {{ id: string, typeKey: string, type: PropType, pos: [number, number, number], yaw?: number,
   *           params?: Record<string, any> }} spec
   */
  constructor(physics, spec) {
    this.id = spec.id;
    this.typeKey = spec.typeKey;
    this.params = spec.params ?? {};
    const { body, colliders } = physics.addBody(spec.type.shapes(this.params), { pos: spec.pos, yaw: spec.yaw }, {
      dynamic: true,
      mass: spec.type.mass,
      friction: spec.type.friction,
      restitution: spec.type.restitution,
      surface: spec.type.surface,
      damping: spec.type.damping,
    });
    this.body = body;
    for (const collider of colliders) physics.watch(collider, this.id, knockThreshold(spec.type.mass ?? 1));
    this.prev = new Float64Array(7);
    this.curr = new Float64Array(7);
    this.capture();
    this.prev.set(this.curr);
  }

  capture() {
    this.prev.set(this.curr);
    const t = this.body.translation(), q = this.body.rotation();
    this.curr[0] = t.x; this.curr[1] = t.y; this.curr[2] = t.z;
    this.curr[3] = q.x; this.curr[4] = q.y; this.curr[5] = q.z; this.curr[6] = q.w;
  }

  /** @returns {PropSnapshot} */
  snapshot() {
    const t = this.body.translation(), q = this.body.rotation(), v = this.body.linvel(), w = this.body.angvel();
    return { id: this.id, type: this.typeKey, p: [t.x, t.y, t.z], q: [q.x, q.y, q.z, q.w], v: [v.x, v.y, v.z], w: [w.x, w.y, w.z] };
  }

  /** @param {PropSnapshot} s */
  restore(s) {
    this.body.setTranslation({ x: s.p[0], y: s.p[1], z: s.p[2] }, true);
    this.body.setRotation({ x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] }, true);
    this.body.setLinvel({ x: s.v[0], y: s.v[1], z: s.v[2] }, true);
    this.body.setAngvel({ x: s.w[0], y: s.w[1], z: s.w[2] }, true);
    this.capture();
    this.prev.set(this.curr);
  }
}
