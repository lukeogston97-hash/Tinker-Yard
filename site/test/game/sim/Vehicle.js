// One RC vehicle in the simulation: a Rapier rigid body driven by Rapier's
// ray-cast vehicle controller, tuned from config/vehicles.js.
import { clamp, lerp, approach } from '../core/math.js';
import { quatFromYaw, rotate, yawOf } from '../core/quat.js';
import { restRideHeight } from '../config/vehicles.js';
import { SURFACES } from '../config/surfaces.js';
import { knockThreshold } from './PhysicsWorld.js';

/**
 * @typedef {import('./PhysicsWorld.js').PhysicsWorld} PhysicsWorld
 * @typedef {import('../config/vehicles.js').VehicleType} VehicleType
 * @typedef {{ throttle: number, steer: number, brake: number }} Controls
 *   throttle -1..1 (negative brakes, then reverses), steer -1 (left) .. 1 (right), brake 0..1
 * @typedef {{ steer: number, spin: number, suspension: number, contact: boolean, surface: string,
 *             point: { x: number, y: number, z: number } }} WheelState where it touches the ground, in world metres
 * @typedef {{ id: string, type: string, livery: string, driver: string | null, spare?: boolean,
 *             p: number[], q: number[], v: number[], w: number[] }} VehicleSnapshot
 */

/** @type {Readonly<Controls>} */
export const NO_CONTROLS = Object.freeze({ throttle: 0, steer: 0, brake: 0 });

/** Motor force falls away towards top speed. @param {number} ratio speed / top speed */
const powerCurve = (ratio) => clamp(1 - ratio * ratio, 0, 1);

/** @param {number[]} a @returns {{ x: number, y: number, z: number }} */
const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });

export class Vehicle {
  /**
   * @param {PhysicsWorld} physics
   * @param {{ id: string, typeKey: string, type: VehicleType, livery: string,
   *           pos: [number, number, number], yaw: number, spare?: boolean }} spec
   */
  constructor(physics, spec) {
    const { id, typeKey, type, livery, pos, yaw } = spec;
    const R = physics.R;
    this.id = id;
    this.typeKey = typeKey;
    this.type = type;
    this.livery = livery;
    this.physics = physics;
    /** @type {string | null} player driving it, null when parked */
    this.driverId = null;
    /** Extra buggy added because every parked one was taken; tidied away when left idle. */
    this.spare = spec.spare ?? false;
    /** Seconds since anyone last drove it. */
    this.idleTime = 0;
    /** @type {Controls} */
    this.controls = { ...NO_CONTROLS };
    this.steerAngle = 0;
    /** m/s forwards (negative in reverse) */
    this.speed = 0;
    /** m/s sideways, positive to the right: how hard it's sliding */
    this.slide = 0;
    this.upright = 1;
    this.stuckTime = 0;

    const w = type.wheel;
    const lx = 2 * (Math.max(...type.wheels.map((m) => Math.abs(m.pos[0]))) + w.radius);
    const lz = 2 * Math.max(...type.wheels.map((m) => Math.abs(m.pos[2])));
    const ly = 0.1;
    const m = type.mass / 12;
    const inertia = { x: m * (ly * ly + lz * lz), y: m * (lx * lx + lz * lz), z: m * (lx * lx + ly * ly) };

    this.body = physics.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(pos[0], pos[1] + restRideHeight(type) + 0.01, pos[2])
        .setRotation(quatFromYaw(yaw))
        .setCanSleep(false)
        .setCcdEnabled(true)
        .setLinearDamping(0.05)
        .setAngularDamping(0.35)
        .setAdditionalMassProperties(type.mass, v3(type.centerOfMass), inertia, { x: 0, y: 0, z: 0, w: 1 }),
    );
    for (const c of type.colliders) {
      const desc = R.ColliderDesc.cuboid(...c.half).setTranslation(...c.pos).setDensity(0).setFriction(0.35).setRestitution(0.15);
      const collider = physics.world.createCollider(desc, this.body);
      physics.surfaces.set(collider.handle, 'plastic');
      physics.watch(collider, id, knockThreshold(type.mass));
    }

    const ctrl = physics.world.createVehicleController(this.body);
    ctrl.indexUpAxis = 1;
    ctrl.setIndexForwardAxis = 0;
    type.wheels.forEach((mount, i) => {
      ctrl.addWheel(v3(mount.pos), { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }, w.restLength, w.radius);
      ctrl.setWheelSuspensionStiffness(i, w.stiffness);
      ctrl.setWheelSuspensionCompression(i, w.compression);
      ctrl.setWheelSuspensionRelaxation(i, w.relaxation);
      ctrl.setWheelMaxSuspensionTravel(i, w.maxTravel);
      ctrl.setWheelMaxSuspensionForce(i, w.maxForce);
      ctrl.setWheelFrictionSlip(i, w.grip);
      ctrl.setWheelSideFrictionStiffness(i, w.sideStiffness);
    });
    this.controller = ctrl;

    /** @type {WheelState[]} */
    this.wheels = type.wheels.map(() => ({ steer: 0, spin: 0, suspension: w.restLength, contact: false, surface: 'grass', point: { x: 0, y: 0, z: 0 } }));
    /** Last two simulated poses [x, y, z, qx, qy, qz, qw], for smooth rendering. */
    this.prev = new Float64Array(7);
    this.curr = new Float64Array(7);
    this.capture();
    this.prev.set(this.curr);
  }

  /** @param {Partial<Controls>} controls */
  setControls(controls) {
    this.controls.throttle = clamp(controls.throttle ?? 0, -1, 1);
    this.controls.steer = clamp(controls.steer ?? 0, -1, 1);
    this.controls.brake = clamp(controls.brake ?? 0, 0, 1);
  }

  /** Applies motor, brakes, steering and tyre grip for one step. Call before the world steps. @param {number} dt */
  update(dt) {
    const { drive, steering, wheel } = this.type;
    const ctrl = this.controller;
    const c = this.driverId === null ? NO_CONTROLS : this.controls;
    const speed = ctrl.currentVehicleSpeed();
    this.speed = speed;

    let engine = 0;
    let brake = drive.coastBrake;
    if (this.driverId === null) {
      brake = drive.brake; // parked: handbrake on
    } else if (c.throttle > 0.02) {
      if (speed < -0.4) brake = drive.brake * c.throttle;
      else { engine = drive.force * c.throttle * powerCurve(speed / drive.topSpeed); brake = 0; }
    } else if (c.throttle < -0.02) {
      if (speed > 0.4) brake = drive.brake * -c.throttle;
      else { engine = -drive.reverseForce * -c.throttle * powerCurve(-speed / drive.reverseTopSpeed); brake = 0; }
    }
    brake = Math.max(brake, c.brake * drive.brake);

    const lock = lerp(steering.lock, steering.highSpeedLock, clamp(Math.abs(speed) / drive.topSpeed, 0, 1));
    // Rapier steers left for positive angles; our input is positive to the right.
    this.steerAngle = approach(this.steerAngle, -c.steer * lock, steering.rate * dt);

    this.type.wheels.forEach((mount, i) => {
      const surface = SURFACES[this.wheels[i].surface] ?? SURFACES.grass;
      ctrl.setWheelSteering(i, mount.steer ? this.steerAngle : 0);
      ctrl.setWheelEngineForce(i, mount.drive ? engine : 0);
      ctrl.setWheelBrake(i, brake);
      ctrl.setWheelFrictionSlip(i, wheel.grip * surface.grip);
      ctrl.setWheelSideFrictionStiffness(i, wheel.sideStiffness * surface.side);
    });
    ctrl.updateVehicle(dt);

    for (let i = 0; i < this.wheels.length; i++) {
      const ws = this.wheels[i];
      ws.steer = ctrl.wheelSteering(i) ?? 0;
      ws.spin = ctrl.wheelRotation(i) ?? 0;
      ws.suspension = ctrl.wheelSuspensionLength(i) ?? wheel.restLength;
      ws.contact = ctrl.wheelIsInContact(i);
      if (ws.contact) {
        const point = ctrl.wheelContactPoint(i);
        if (point) {
          ws.surface = this.physics.surfaceAt(ctrl.wheelGroundObject(i), point);
          ws.point.x = point.x; ws.point.y = point.y; ws.point.z = point.z;
        }
      }
    }

    const q = this.body.rotation(), v = this.body.linvel();
    const right = rotate(q, { x: 0, y: 0, z: 1 });
    this.slide = v.x * right.x + v.y * right.y + v.z * right.z;
    this.upright = rotate(q, { x: 0, y: 1, z: 0 }).y;
    this.stuckTime = this.upright < 0.35 && Math.abs(speed) < 0.6 ? this.stuckTime + dt : 0;
  }

  /** True when it has been on its side or roof for a moment. */
  get needsReset() {
    return this.stuckTime > 1.2;
  }

  /** Puts it back on its wheels where it is, facing the same way. */
  reset() {
    const p = this.body.translation();
    const yaw = yawOf(this.body.rotation());
    const drop = this.physics.castRay({ x: p.x, y: p.y + 1.5, z: p.z }, { x: 0, y: -1, z: 0 }, 4, this.body);
    const groundY = drop === null ? p.y : p.y + 1.5 - drop;
    this.body.setTranslation({ x: p.x, y: groundY + restRideHeight(this.type) + 0.08, z: p.z }, true);
    this.body.setRotation(quatFromYaw(yaw), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steerAngle = 0;
    this.stuckTime = 0;
  }

  /** Takes it out of the world for good. */
  dispose() {
    this.physics.world.removeVehicleController(this.controller);
    this.physics.removeBody(this.body);
  }

  /** Records the pose after a world step. */
  capture() {
    this.prev.set(this.curr);
    const t = this.body.translation(), q = this.body.rotation();
    this.curr[0] = t.x; this.curr[1] = t.y; this.curr[2] = t.z;
    this.curr[3] = q.x; this.curr[4] = q.y; this.curr[5] = q.z; this.curr[6] = q.w;
  }

  /** @returns {VehicleSnapshot} */
  snapshot() {
    const t = this.body.translation(), q = this.body.rotation(), v = this.body.linvel(), w = this.body.angvel();
    return {
      id: this.id, type: this.typeKey, livery: this.livery, driver: this.driverId, spare: this.spare,
      p: [t.x, t.y, t.z], q: [q.x, q.y, q.z, q.w], v: [v.x, v.y, v.z], w: [w.x, w.y, w.z],
    };
  }

  /** @param {VehicleSnapshot} s */
  restore(s) {
    this.body.setTranslation(v3(s.p), true);
    this.body.setRotation({ x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] }, true);
    this.body.setLinvel(v3(s.v), true);
    this.body.setAngvel(v3(s.w), true);
    this.capture();
    this.prev.set(this.curr);
  }
}
