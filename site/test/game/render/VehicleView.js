// Draws one simulated vehicle: chassis pose from physics (smoothed between
// steps), wheels steered, spun and moved with the suspension.
import * as THREE from 'three';
import { createBuggy } from './models/buggy.js';
import { batchStatic, NO_BATCH } from './batch.js';
import { applyPose } from './YardView.js';
import { LIVERIES, restRideHeight } from '../config/vehicles.js';

/** @typedef {import('../sim/Vehicle.js').Vehicle} Vehicle */

/** @type {Record<string, typeof createBuggy>} model builders by VehicleType.model */
const MODELS = { buggy: createBuggy };

export class VehicleView {
  /**
   * @param {Vehicle} vehicle
   * @param {THREE.Object3D} parent
   * @param {'low' | 'medium' | 'high'} detail
   */
  constructor(vehicle, parent, detail) {
    this.vehicle = vehicle;
    const build = MODELS[vehicle.type.model];
    if (!build) throw new Error(`No model "${vehicle.type.model}"`);
    const { chassis, wheels } = build(LIVERIES[vehicle.livery], { knobs: detail !== 'low' });
    batchStatic(chassis);
    for (const w of wheels) {
      w.spinner.userData[NO_BATCH] = true; // spins on its own
      batchStatic(w.pivot);
      batchStatic(w.spinner);
    }
    this.root = new THREE.Group();
    this.root.name = vehicle.id;
    chassis.position.y = -restRideHeight(vehicle.type);
    this.root.add(chassis);
    this.wheels = wheels;
    for (const w of wheels) this.root.add(w.pivot);
    parent.add(this.root);
    this.forward = new THREE.Vector3();
  }

  /** @param {number} alpha */
  update(alpha) {
    const v = this.vehicle;
    applyPose(this.root, v.prev, v.curr, alpha);
    const mounts = v.type.wheels;
    for (let i = 0; i < this.wheels.length; i++) {
      const ws = v.wheels[i], m = mounts[i].pos, w = this.wheels[i];
      w.pivot.position.set(m[0], m[1] - ws.suspension, m[2]);
      w.pivot.rotation.y = ws.steer;
      w.spinner.rotation.z = -ws.spin;
    }
  }

  /** World-space nose direction. */
  get heading() {
    return this.forward.set(1, 0, 0).applyQuaternion(this.root.quaternion);
  }

  dispose() {
    this.root.removeFromParent();
  }
}
