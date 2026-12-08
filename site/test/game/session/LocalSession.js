// The yard simulated on this device (stage 1, and offline play later).
import { FixedStep } from '../core/FixedStep.js';

/** @typedef {import('./Session.js').Session} Session */
/** @typedef {import('../sim/Simulation.js').Simulation} Simulation */
/** @typedef {import('../sim/Vehicle.js').Controls} Controls */

/** @implements {Session} */
export class LocalSession {
  /** @param {Simulation} world @param {string} playerId */
  constructor(world, playerId) {
    this.world = world;
    this.playerId = playerId;
    this.live = false;
    // keeps real time down to 10 frames a second; slower devices see slow motion, never a freeze
    this.clock = new FixedStep(world.dt, Math.ceil(0.1 / world.dt));
  }

  /** Lets the parked buggies settle onto their suspension before anyone looks. */
  async start() {
    const steps = Math.round(0.5 / this.world.dt);
    for (let i = 0; i < steps; i++) this.world.step();
  }

  join() {
    return this.world.join(this.playerId);
  }

  leave() {
    this.world.leave(this.playerId);
  }

  switchVehicle() {
    return this.world.switchVehicle(this.playerId);
  }

  resetVehicle() {
    this.world.resetVehicle(this.playerId);
  }

  /** @param {Controls} controls */
  setControls(controls) {
    this.world.setControls(this.playerId, controls);
  }

  vehicle() {
    return this.world.vehicleOf(this.playerId);
  }

  /** @param {number} elapsed */
  update(elapsed) {
    return this.clock.advance(elapsed, () => this.world.step());
  }
}
