// The Backyard: the one Tinkeryard map. Everything placed in the world is
// listed here as data, so growing the yard means adding entries, not code.
// World frame: +X east, +Y up, +Z south. Metres. Yaw is radians about +Y.
// Layout: house along the south fence, shed in the south-east corner with its
// roller door facing west across the lawn to the dirt patch in the north-west.

/**
 * @typedef {[number, number, number]} Vec3
 * @typedef {{ id?: string, type: string, pos: Vec3, yaw?: number, params?: Record<string, any> }} Placement
 * @typedef {{ type: string, livery: string, pos: Vec3, yaw: number }} ParkedVehicle
 * @typedef {{ pos: Vec3, yaw: number }} SpawnPoint
 * @typedef {{ min: Vec3, max: Vec3, count: number }} GlintArea  world-space box of menu sun glints
 * @typedef {{ kind: 'roller' | 'table' | 'mound', x: number, z: number, length: number, width: number,
 *             height: number, yaw?: number }} DirtFeature
 * @typedef {{
 *   sunAzimuth: number, sunElevation: number, sunColor: number, sunIntensity: number,
 *   fillAzimuth: number, fillElevation: number, fillColor: number, fillIntensity: number,
 *   skyZenith: number, skyHorizon: number, skyGain: number, hemiSky: number, hemiGround: number,
 *   hemiIntensity: number, envIntensity: number, exposure: number, fog: number, fogDensity: number,
 * }} LightingPreset
 *   Angles in radians: azimuth round from +X towards +Z, elevation up from the horizon.
 *   The fill is a soft, shadowless light from behind the camera.
 */

const WEST = Math.PI; // yaw that points a vehicle's nose to -X
const FLOOR = 0.02; // top of the concrete slabs

export const YARD = {
  id: 'backyard',
  name: 'The Backyard',
  bounds: { x0: -11, x1: 11, z0: -9, z1: 9 },

  ground: {
    size: [24, 20], // heightfield footprint, a little past the fences
    cell: 0.2,
    seed: 7,
    lawnBumps: 0.035, // gentle undulation of the lawn, metres
    dirt: {
      x0: -10.2, x1: -1.6, z0: -8.2, z1: -1.2,
      edgeNoise: 0.6, // how ragged the lawn/dirt edge is, metres
      features: /** @type {DirtFeature[]} */ ([
        { kind: 'roller', x: -8.4, z: -4.6, length: 3.4, width: 0.9, height: 0.2 },
        { kind: 'roller', x: -7.2, z: -4.6, length: 3.4, width: 0.9, height: 0.22 },
        { kind: 'roller', x: -6.0, z: -4.6, length: 3.4, width: 0.9, height: 0.2 },
        { kind: 'table', x: -3.8, z: -6.4, length: 2.6, width: 1.6, height: 0.3 },
        { kind: 'mound', x: -3.4, z: -2.6, length: 2.2, width: 2.0, height: 0.26 },
        { kind: 'mound', x: -9.0, z: -7.2, length: 1.6, width: 1.6, height: 0.34 },
      ]),
    },
  },

  /** @type {Placement[]} */
  props: [
    // structures
    { id: 'shed', type: 'shed', pos: [9.1, FLOOR, 5.6], yaw: Math.PI / 2 }, // roller door faces west
    { type: 'slab', pos: [8.9, 0, 4.75], params: { size: [4.0, 6.2], height: FLOOR } }, // shed floor
    { type: 'slab', pos: [5.25, 0, 3.5], params: { size: [3.3, 3.6], height: FLOOR } }, // apron outside the roller door
    { type: 'slab', pos: [-4.2, 0, 7.17], params: { size: [13.4, 3.56], height: FLOOR } }, // patio
    { type: 'houseWall', pos: [0, 0, 9.07], params: { length: 22.2, height: 2.7 } },
    { type: 'fence', pos: [0, 0, -9.05], params: { length: 22.2 } },
    { type: 'fence', pos: [-11.05, 0, 0], yaw: Math.PI / 2, params: { length: 18.2 } },
    { type: 'fence', pos: [11.05, 0, 0], yaw: Math.PI / 2, params: { length: 18.2 } },

    // garden
    { type: 'gardenBed', pos: [7.0, 0, 8.45], params: { size: [7.6, 1.0] } },
    { type: 'gardenBed', pos: [6.2, 0, -8.45], params: { size: [7.4, 1.0] } },
    { type: 'gardenBed', pos: [-10.6, 0, -2.1], yaw: Math.PI / 2, params: { size: [13.0, 0.7], hedge: true } }, // west fence
    { type: 'gardenBed', pos: [-5.9, 0, -8.65], params: { size: [8.6, 0.7], hedge: true } }, // north fence, behind the dirt
    { type: 'gumTree', pos: [8.3, 0, -4.8] },
    { type: 'hillsHoist', pos: [4.4, 0, -3.4] },

    // things to drive at, over and through
    { type: 'ramp', pos: [2.8, 0, -3.1], yaw: Math.PI, params: { length: 0.9, width: 0.6, height: 0.18 } },
    { type: 'ramp', pos: [-3.4, FLOOR, 7.0], params: { length: 0.8, width: 0.55, height: 0.14 } },
    { type: 'ramp', pos: [-1.4, 0, 3.9], yaw: -Math.PI / 2, params: { length: 1.1, width: 0.7, height: 0.24 } },
    { type: 'palletStack', pos: [-9.9, FLOOR, 7.9], params: { count: 2 } },
    { type: 'cableDrum', pos: [0.2, FLOOR, 8.15] },
    { type: 'tyreStack', pos: [-9.8, 0, 3.4], params: { count: 3 } },
    { type: 'tyreStack', pos: [-9.0, 0, 4.1], params: { count: 1 } },

    // loose things that move when you hit them
    { type: 'cone', pos: [-8.6, FLOOR, 6.3] },
    { type: 'cone', pos: [-7.3, FLOOR, 6.3] },
    { type: 'cone', pos: [-6.0, FLOOR, 6.3] },
    { type: 'cone', pos: [-4.7, FLOOR, 6.3] },
    { type: 'cone', pos: [-2.6, 0, -1.0] },
    { type: 'cone', pos: [-1.7, 0, -0.6] },
    { type: 'brick', pos: [-1.1, 0, -5.4], yaw: 0.3 },
    { type: 'brick', pos: [-0.86, 0, -5.4], yaw: 0.3 },
    { type: 'brick', pos: [-0.98, 0.076, -5.38], yaw: 0.25 },
    { type: 'ball', pos: [2.2, 0, 0.6] },
  ],

  /**
   * Beyond the fences, for depth: [x, z, crown size, crown height] trees and
   * [x, z, width, depth, yaw] roofs. The north-west is kept low and open: it's
   * the sunset sky seen through the shed door in the main menu.
   */
  surroundings: {
    trees: /** @type {[number, number, number, number][]} */ ([
      [-13.5, 12.5, 2.6, 4.2], [2.5, -14, 2.4, 4.4], [6.5, -16.5, 3.2, 5], [10.5, -13, 2.2, 3.8], [14, -17, 3, 4.6],
      [14, -9, 2.6, 4.2], [16.5, -3, 3.2, 4.8], [14.5, 3, 2.4, 4], [17, 8, 3, 4.6], [15, 13.5, 2.6, 4.2],
      [-12, 15, 3, 4.6], [-4, 14, 2.6, 4.2], [5, 16, 3.2, 5], [12, 14.5, 2.4, 4],
      [-14.5, 6, 2.8, 4.4], [-17, 10.5, 3.2, 5], [-15, -1, 2.2, 3.6],
    ]),
    roofs: /** @type {[number, number, number, number, number][]} */ ([
      [7, -18, 10, 6, -0.05], [-18.5, 5, 7, 10, 0.02], [18, -3, 7, 9, 0],
    ]),
  },

  /** Buggies parked on the apron outside the shed, noses to the yard, ready to drive. */
  vehicles: /** @type {ParkedVehicle[]} */ ([
    { type: 'buggy', livery: 'orange', pos: [4.6, FLOOR, 2.4], yaw: WEST },
    { type: 'buggy', livery: 'blue', pos: [4.6, FLOOR, 3.1], yaw: WEST },
    { type: 'buggy', livery: 'green', pos: [4.6, FLOOR, 3.8], yaw: WEST },
    { type: 'buggy', livery: 'yellow', pos: [4.6, FLOOR, 4.5], yaw: WEST },
  ]),

  /** Where extra buggies appear when every parked one is taken. */
  spawnPoints: /** @type {SpawnPoint[]} */ ([
    { pos: [3.6, 0, 2.4], yaw: WEST }, { pos: [3.6, 0, 3.1], yaw: WEST }, { pos: [3.6, 0, 3.8], yaw: WEST },
    { pos: [3.6, 0, 4.5], yaw: WEST }, { pos: [3.6, 0, 1.7], yaw: WEST },
  ]),

  /** The main menu looks along the workbench and out of the shed door (camera and target in the shed's frame). */
  menuShot: {
    camera: /** @type {Vec3} */ ([0.27, 1.05, -0.76]),
    target: /** @type {Vec3} */ ([0.87, 0.965, -1.8]),
    /** Camera flights to and from the yard pass these points: just inside the roller door, then just outside (shed frame). */
    exit: /** @type {Vec3[]} */ ([[2.3, 1.65, -1.75], [2.2, 1.35, -3.4]]),
    /** Sun sparkling in the hedges seen through the door (world boxes), soft bokeh in the menu. */
    glints: /** @type {GlintArea[]} */ ([
      { min: [-9.9, 0.5, -8.2], max: [-9.4, 1.6, 3.2], count: 34 },
      { min: [-9.6, 0.5, -8.0], max: [-2.0, 1.5, -7.6], count: 18 },
    ]),
  },

  lighting: /** @type {Record<'menu' | 'play', LightingPreset>} */ ({
    menu: {
      sunAzimuth: -2.38, sunElevation: 0.09, sunColor: 0xffcf98, sunIntensity: 4.2,
      fillAzimuth: 0.79, fillElevation: 0.65, fillColor: 0xfff1e2, fillIntensity: 0.35,
      skyZenith: 0x6894cf, skyHorizon: 0xffc38c, skyGain: 0.5, hemiSky: 0xffe6c9, hemiGround: 0x3b3027,
      hemiIntensity: 0.35, envIntensity: 0.35, exposure: 0.9, fog: 0xf0c39a, fogDensity: 0.012,
    },
    play: {
      sunAzimuth: -1.9, sunElevation: 0.75, sunColor: 0xfff0dc, sunIntensity: 3.2,
      fillAzimuth: 1.2, fillElevation: 0.5, fillColor: 0xfff1e2, fillIntensity: 0,
      skyZenith: 0x3d74c4, skyHorizon: 0xcfe3f2, skyGain: 0.85, hemiSky: 0xdbe9ff, hemiGround: 0x4a4230,
      hemiIntensity: 0.55, envIntensity: 0.5, exposure: 1.0, fog: 0xc9dcec, fogDensity: 0.008,
    },
  }),
};
