// The yard simulation: physics world, vehicles, loose props and who is driving
// what. It has no rendering or browser code, so the same class can run on the
// game server for the online yard (stage 2).
import { Emitter } from '../core/Emitter.js';
import { PhysicsWorld } from './PhysicsWorld.js';
import { buildTerrain } from './terrain.js';
import { Vehicle } from './Vehicle.js';
import { Prop } from './Prop.js';
import { PROP_TYPES } from '../config/props/index.js';
import { VEHICLE_TYPES, LIVERIES } from '../config/vehicles.js';

/**
 * @typedef {typeof import('../config/yard.js').YARD} YardConfig
 * @typedef {import('./Vehicle.js').Controls} Controls
 * @typedef {import('./Vehicle.js').VehicleSnapshot} VehicleSnapshot
 * @typedef {import('./Prop.js').PropSnapshot} PropSnapshot
 * @typedef {{ id: string, typeKey: string, pos: [number, number, number], yaw: number, params: Record<string, any> }} StaticProp
 * @typedef {{ tick: number, vehicles: VehicleSnapshot[], props: PropSnapshot[] }} WorldSnapshot
 * @typedef {{
 *   vehicleAdded: Vehicle,
 *   vehicleRemoved: Vehicle,
 *   driverChanged: { vehicle: Vehicle, playerId: string | null },
 *   impact: import('./PhysicsWorld.js').Impact,
 * }} SimulationEvents
 * @typedef {{ tickRate?: number, spareIdleSeconds?: number }} SimulationOptions
 */

/** Physics steps per second. RC cars are small and quick, so we step often. */
export const TICK_RATE = 120;

/** A spare buggy nobody has driven for this long is tidied away. */
export const SPARE_IDLE_SECONDS = 90;

/**
 * Where the lawn is levelled so slabs, paths and the sandpit sit flush.
 * @param {YardConfig} yard
 * @returns {import('./terrain.js').Rect[]}
 */
function flatAreas(yard) {
  return yard.props.flatMap((p) => {
    const footprint = PROP_TYPES[p.type]?.footprint;
    if (!footprint) return [];
    const [w, d] = footprint(p.params ?? {});
    const turned = Math.abs(Math.sin(p.yaw ?? 0)) > 0.7;
    const hx = (turned ? d : w) / 2, hz = (turned ? w : d) / 2;
    return [{ x0: p.pos[0] - hx, x1: p.pos[0] + hx, z0: p.pos[2] - hz, z1: p.pos[2] + hz }];
  });
}

/** @extends {Emitter<SimulationEvents>} */
export class Simulation extends Emitter {
  /**
   * @param {import('./PhysicsWorld.js').Rapier} R initialised Rapier module
   * @param {YardConfig} yard
   * @param {SimulationOptions} [options]
   */
  constructor(R, yard, options = {}) {
    super();
    this.yard = yard;
    this.dt = 1 / (options.tickRate ?? TICK_RATE);
    this.spareIdleSeconds = options.spareIdleSeconds ?? SPARE_IDLE_SECONDS;
    this.tick = 0;
    this.physics = new PhysicsWorld(R, this.dt);
    this.terrain = buildTerrain(yard.ground, flatAreas(yard));
    this.physics.addTerrain(this.terrain);

    /** @type {Map<string, Vehicle>} */
    this.vehicles = new Map();
    /** @type {Map<string, Prop>} */
    this.props = new Map();
    /** @type {StaticProp[]} placed fixed props, for the renderer */
    this.statics = [];
    /** @type {Map<string, string>} player id -> vehicle id */
    this.drivers = new Map();
    this.nextId = 1;

    for (const placement of yard.props) this.#place(placement);
    for (const v of yard.vehicles) this.addVehicle(v.type, v.livery, v.pos, v.yaw);
  }

  /** @param {import('../config/yard.js').Placement} p */
  #place(p) {
    const type = PROP_TYPES[p.type];
    if (!type) throw new Error(`Unknown prop type "${p.type}"`);
    const id = p.id ?? `${p.type}-${this.nextId++}`;
    if (type.dynamic) {
      this.props.set(id, new Prop(this.physics, { id, typeKey: p.type, type, pos: p.pos, yaw: p.yaw, params: p.params }));
      return;
    }
    const params = p.params ?? {};
    this.physics.addBody(type.shapes(params), { pos: p.pos, yaw: p.yaw }, {
      surface: type.surface, friction: type.friction, restitution: type.restitution,
    });
    this.statics.push({ id, typeKey: p.type, pos: p.pos, yaw: p.yaw ?? 0, params });
  }

  /**
   * @param {string} typeKey key in VEHICLE_TYPES
   * @param {string} livery key in LIVERIES
   * @param {[number, number, number]} pos ground position
   * @param {number} yaw
   * @param {{ id?: string, spare?: boolean }} [extra] id when restoring a saved yard
   */
  addVehicle(typeKey, livery, pos, yaw, extra = {}) {
    const type = VEHICLE_TYPES[typeKey];
    if (!type) throw new Error(`Unknown vehicle type "${typeKey}"`);
    if (!LIVERIES[livery]) throw new Error(`Unknown livery "${livery}"`);
    const id = extra.id ?? `v${this.nextId++}`;
    if (this.vehicles.has(id)) throw new Error(`Vehicle "${id}" already exists`);
    const n = /^v(\d+)$/.exec(id);
    if (n) this.nextId = Math.max(this.nextId, Number(n[1]) + 1); // restored ids never clash with new ones
    const vehicle = new Vehicle(this.physics, { id, typeKey, type, livery, pos, yaw, spare: extra.spare });
    this.vehicles.set(id, vehicle);
    this.emit('vehicleAdded', vehicle);
    return vehicle;
  }

  /** @param {string} id */
  removeVehicle(id) {
    const vehicle = this.vehicles.get(id);
    if (!vehicle) return;
    if (vehicle.driverId) this.#release(vehicle);
    this.vehicles.delete(id);
    vehicle.dispose();
    this.emit('vehicleRemoved', vehicle);
  }

  /** Advances the world by one fixed step. */
  step() {
    for (const v of this.vehicles.values()) v.update(this.dt);
    this.physics.step();
    this.tick++;
    for (const v of this.vehicles.values()) v.capture();
    for (const p of this.props.values()) p.capture();
    this.physics.drainImpacts((impact) => this.emit('impact', impact));
    this.#tidySpares();
  }

  /** Spare buggies go back in the shed once nobody wants them. */
  #tidySpares() {
    for (const v of this.vehicles.values()) {
      v.idleTime = v.driverId === null ? v.idleTime + this.dt : 0;
      if (v.spare && v.idleTime >= this.spareIdleSeconds) this.removeVehicle(v.id);
    }
  }

  // Players and vehicles ------------------------------------------------------

  /** @param {string} playerId */
  vehicleOf(playerId) {
    const id = this.drivers.get(playerId);
    return id ? this.vehicles.get(id) : undefined;
  }

  /** Vehicles nobody is driving, in yard order. */
  freeVehicles() {
    return [...this.vehicles.values()].filter((v) => v.driverId === null);
  }

  /**
   * Puts a player in a free vehicle, adding a new buggy if every one is taken.
   * @param {string} playerId
   */
  join(playerId) {
    const current = this.vehicleOf(playerId);
    if (current) return current;
    const vehicle = this.freeVehicles()[0] ?? this.#spawnSpare();
    this.#claim(playerId, vehicle);
    return vehicle;
  }

  /** @param {string} playerId */
  leave(playerId) {
    const vehicle = this.vehicleOf(playerId);
    if (vehicle) this.#release(vehicle);
  }

  /**
   * Moves a player to the next free vehicle after their current one (Tab).
   * Returns the new vehicle, or undefined if there is nothing free.
   * @param {string} playerId
   */
  switchVehicle(playerId) {
    const current = this.vehicleOf(playerId);
    const all = [...this.vehicles.values()];
    const start = current ? all.indexOf(current) : -1;
    for (let k = 1; k <= all.length; k++) {
      const candidate = all[(start + k) % all.length];
      if (candidate.driverId === null) {
        if (current) this.#release(current);
        this.#claim(playerId, candidate);
        return candidate;
      }
    }
    return undefined;
  }

  /** @param {string} playerId @param {Partial<Controls>} controls */
  setControls(playerId, controls) {
    this.vehicleOf(playerId)?.setControls(controls);
  }

  /** @param {string} playerId */
  resetVehicle(playerId) {
    this.vehicleOf(playerId)?.reset();
  }

  /** @param {string} playerId @param {Vehicle} vehicle */
  #claim(playerId, vehicle) {
    vehicle.driverId = playerId;
    this.drivers.set(playerId, vehicle.id);
    this.emit('driverChanged', { vehicle, playerId });
  }

  /** @param {Vehicle} vehicle */
  #release(vehicle) {
    if (vehicle.driverId) this.drivers.delete(vehicle.driverId);
    vehicle.driverId = null;
    vehicle.setControls({});
    this.emit('driverChanged', { vehicle, playerId: null });
  }

  #spawnSpare() {
    const liveries = Object.keys(LIVERIES);
    const livery = liveries[this.vehicles.size % liveries.length];
    const taken = [...this.vehicles.values()].map((v) => v.body.translation());
    const spot = this.yard.spawnPoints.find(({ pos: [x, , z] }) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > 0.6))
      ?? this.yard.spawnPoints[0];
    const [x, y, z] = spot.pos;
    return this.addVehicle('buggy', livery, [x, Math.max(y, this.terrain.heightAt(x, z)), z], spot.yaw, { spare: true });
  }

  // Saving and syncing --------------------------------------------------------

  /** Everything needed to recreate the moving parts of the yard. @returns {WorldSnapshot} */
  snapshot() {
    return {
      tick: this.tick,
      vehicles: [...this.vehicles.values()].map((v) => v.snapshot()),
      props: [...this.props.values()].map((p) => p.snapshot()),
    };
  }

  /** @param {WorldSnapshot} snap */
  restore(snap) {
    for (const s of snap.vehicles) {
      const vehicle = this.vehicles.get(s.id) ?? this.addVehicle(s.type, s.livery, [s.p[0], s.p[1], s.p[2]], 0, { id: s.id, spare: s.spare });
      vehicle.restore(s);
    }
    for (const s of snap.props) this.props.get(s.id)?.restore(s);
    this.tick = snap.tick;
  }
}
