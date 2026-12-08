// Everything drawn in 3D for one yard: lighting, the yard itself and a view
// for every vehicle. It follows the simulation's events, so vehicles that
// appear or get tidied away (spares now, other players online) just work.
import * as THREE from 'three';
import { Environment } from './Environment.js';
import { YardView } from './YardView.js';
import { VehicleView } from './VehicleView.js';
import { Dust } from './Dust.js';
import { BENCH_BUGGY } from './shed.js';
import { buildSunGlints } from './menuDressing.js';
import { QUALITY_PRESETS } from '../config/quality.js';

/**
 * @typedef {import('../sim/Simulation.js').Simulation} Simulation
 * @typedef {import('../sim/Vehicle.js').Vehicle} Vehicle
 * @typedef {import('./materials.js').Materials} Materials
 * @typedef {{ camera: THREE.Vector3, target: THREE.Vector3, subject: THREE.Vector3, exit: THREE.Vector3[] }} MenuShot
 *   subject is what the shot is focused on; exit is the way out to the yard for camera flights
 */

export class WorldView {
  /**
   * @param {Simulation} world
   * @param {THREE.Scene} scene
   * @param {THREE.WebGLRenderer} renderer
   * @param {Materials} materials
   * @param {'low' | 'medium' | 'high'} detail level of model detail, fixed for the session
   */
  constructor(world, scene, renderer, materials, detail) {
    this.world = world;
    this.detail = detail;
    this.env = new Environment(scene, renderer);
    this.yard = new YardView(world, scene, materials, detail);
    this.vehicleLayer = new THREE.Group();
    this.vehicleLayer.name = 'vehicles';
    scene.add(this.vehicleLayer);
    this.glints = buildSunGlints(world.yard.menuShot.glints);
    scene.add(this.glints);
    this.dust = new Dust(scene, QUALITY_PRESETS[detail].particles);
    /** @type {Map<string, VehicleView>} */
    this.vehicles = new Map();
    for (const v of world.vehicles.values()) this.#add(v);
    this.unsubscribe = [
      world.on('vehicleAdded', (v) => this.#add(v)),
      world.on('vehicleRemoved', (v) => this.#remove(v)),
      world.on('impact', (k) => this.dust.fromImpact(k)),
    ];
  }

  /** @param {Vehicle} vehicle */
  #add(vehicle) {
    this.vehicles.set(vehicle.id, new VehicleView(vehicle, this.vehicleLayer, this.detail));
  }

  /** @param {Vehicle} vehicle */
  #remove(vehicle) {
    this.vehicles.get(vehicle.id)?.dispose();
    this.vehicles.delete(vehicle.id);
  }

  /** @param {Vehicle} vehicle */
  viewOf(vehicle) {
    return this.vehicles.get(vehicle.id);
  }

  /**
   * The main menu camera: inside the shed, along the bench, out the door.
   * Falls back to a view over the yard if the map has no shed.
   * @returns {MenuShot}
   */
  menuShot() {
    const shed = this.yard.shed;
    const shot = this.world.yard.menuShot;
    if (!shed) {
      return { camera: new THREE.Vector3(0, 5, 12), target: new THREE.Vector3(0, 0, 0), subject: new THREE.Vector3(0, 0, 0), exit: [] };
    }
    shed.updateWorldMatrix(true, false);
    return {
      camera: shed.localToWorld(new THREE.Vector3(...shot.camera)),
      target: shed.localToWorld(new THREE.Vector3(...shot.target)),
      subject: shed.localToWorld(BENCH_BUGGY.pos.clone()),
      exit: shot.exit.map((p) => shed.localToWorld(new THREE.Vector3(...p))),
    };
  }

  /** Menu-only touches (sun glints for the bokeh). @param {boolean} on */
  setMenuDressing(on) {
    this.glints.visible = on;
  }

  /**
   * @param {number} alpha blend between the last two physics steps
   * @param {number} dt real seconds
   * @param {THREE.Vector3} eye where the camera is (effects far away are skipped)
   */
  update(alpha, dt, eye) {
    this.yard.update(alpha);
    for (const view of this.vehicles.values()) view.update(alpha);
    this.dust.fromTyres(this.world.vehicles.values(), dt, eye);
    this.dust.update(dt);
    this.env.update(dt);
  }

  dispose() {
    for (const off of this.unsubscribe) off();
  }
}
