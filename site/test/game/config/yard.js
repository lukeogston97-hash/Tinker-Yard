// The Backyard: the one Tinkeryard map. Everything placed in the world is
// listed here as data, so growing the yard means adding entries, not code.
// World frame: +X east, +Y up, +Z south. Metres. Yaw is radians about +Y.
//
// Layout (32 x 26 m inside the fences):
// - House and patio along the south fence; rainwater tank and bins at its east end.
// - Tinker shed in the south-east corner, roller door facing west, four buggies
//   parked on the apron outside.
// - Dirt track in the north-west: rollers, a tabletop, a banked berm, mounds.
// - Lawn in the middle: Hills Hoist, trampoline, sandpit, jumps, pipes, cones.
// - Hedges along the west and north fences: the sunset backdrop for the menu.

/**
 * @typedef {[number, number, number]} Vec3
 * @typedef {{ id?: string, type: string, pos: Vec3, yaw?: number, params?: Record<string, any> }} Placement
 * @typedef {{ type: string, livery: string, pos: Vec3, yaw: number }} ParkedVehicle
 * @typedef {{ pos: Vec3, yaw: number }} SpawnPoint
 * @typedef {{ min: Vec3, max: Vec3, count: number }} GlintArea  world-space box of menu sun glints
 * @typedef {{ kind: 'roller' | 'table' | 'mound', x: number, z: number, length: number, width: number,
 *             height: number, yaw?: number }
 *         | { kind: 'berm', x: number, z: number, radius: number, width: number, height: number,
 *             from: number, sweep: number }} DirtFeature
 *   berm: a banked turn around (x, z), rising to the outside; from and sweep are angles in radians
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
  bounds: { x0: -16, x1: 16, z0: -13, z1: 13 },

  ground: {
    size: [34, 28], // heightfield footprint, a little past the fences
    cell: 0.2,
    seed: 7,
    lawnBumps: 0.035, // gentle undulation of the lawn, metres
    dirt: {
      x0: -15.2, x1: -3.5, z0: -12.2, z1: -2.5,
      edgeNoise: 0.6, // how ragged the lawn/dirt edge is, metres
      features: /** @type {DirtFeature[]} */ ([
        { kind: 'roller', x: -9.6, z: -5.2, length: 3.0, width: 0.9, height: 0.2 },
        { kind: 'roller', x: -8.4, z: -5.2, length: 3.0, width: 0.9, height: 0.22 },
        { kind: 'roller', x: -7.2, z: -5.2, length: 3.0, width: 0.9, height: 0.2 },
        { kind: 'berm', x: -12.2, z: -8.8, radius: 2.4, width: 1.3, height: 0.34, from: Math.PI, sweep: Math.PI / 2 },
        { kind: 'table', x: -8.0, z: -10.8, length: 2.8, width: 1.8, height: 0.3, yaw: Math.PI / 2 },
        { kind: 'mound', x: -5.0, z: -4.2, length: 2.4, width: 2.2, height: 0.28 },
        { kind: 'mound', x: -4.8, z: -9.4, length: 1.8, width: 1.8, height: 0.3 },
        { kind: 'mound', x: -13.6, z: -4.0, length: 1.6, width: 1.6, height: 0.25 },
      ]),
    },
  },

  /** @type {Placement[]} */
  props: [
    // house, shed, slabs and fences
    { id: 'shed', type: 'shed', pos: [14.1, FLOOR, 10.6], yaw: Math.PI / 2 }, // roller door faces west
    { type: 'slab', pos: [13.9, 0, 9.75], params: { size: [4.0, 6.2], height: FLOOR } }, // shed floor
    { type: 'slab', pos: [10.15, 0, 8.5], params: { size: [3.5, 3.8], height: FLOOR } }, // apron outside the roller door
    { type: 'slab', pos: [-6.0, 0, 11.05], params: { size: [18.0, 3.8], height: FLOOR } }, // patio
    { type: 'pavers', pos: [5.7, 0, 10.2], params: { size: [5.4, 1.2], height: FLOOR } }, // path from the patio to the shed
    { type: 'houseWall', pos: [-5.0, 0, 13.07], params: { length: 22.2, height: 2.7, acAt: 7.4 } },
    { type: 'fence', pos: [11.05, 0, 13.05], params: { length: 9.9 } }, // south, behind the shed
    { type: 'fence', pos: [0, 0, -13.05], params: { length: 32.2 } },
    { type: 'fence', pos: [-16.05, 0, 0], yaw: Math.PI / 2, params: { length: 26.2 } },
    { type: 'fence', pos: [16.05, 0, 0], yaw: Math.PI / 2, params: { length: 26.2 } },

    // garden
    { type: 'gardenBed', pos: [-15.6, 0, -4.5], yaw: Math.PI / 2, params: { size: [16.0, 0.8], hedge: true } }, // west fence
    { type: 'gardenBed', pos: [-9.0, 0, -12.6], params: { size: [12.0, 0.8], hedge: true } }, // north fence, behind the dirt
    { type: 'gardenBed', pos: [8.6, 0, -12.5], params: { size: [9.0, 1.0] } },
    { type: 'veggieBed', pos: [15.35, 0, -1.6], yaw: Math.PI / 2, params: { size: [3.6, 1.1] } },
    { type: 'gumTree', pos: [12.4, 0, -9.6] },
    { type: 'gumTree', pos: [5.2, 0, -10.6] },
    { type: 'lemonTree', pos: [-12.6, 0, 6.6] },
    { type: 'hillsHoist', pos: [2.4, 0, 1.8] },
    { type: 'trampoline', pos: [-0.6, 0, -8.8] },
    { type: 'sandpit', pos: [-1.2, 0, 6.2], params: { size: [2.2, 2.2] } },
    { type: 'waterTank', pos: [4.6, 0, 12.0] },
    { type: 'dogKennel', pos: [15.2, 0, 3.2], yaw: Math.PI },
    { type: 'woodpile', pos: [15.4, 0, 5.4], yaw: Math.PI / 2 },
    { type: 'brickPallet', pos: [10.3, 0, 12.0] },
    { type: 'bbq', pos: [-2.4, FLOOR, 12.55] },
    { type: 'outdoorTable', pos: [-7.0, FLOOR, 10.9] },

    // things to drive at, over, under and through
    { type: 'tabletop', pos: [6.2, 0, -2.2], params: { length: 2.6, top: 0.9, width: 1.1, height: 0.24 } },
    { type: 'quarterPipe', pos: [-2.6, 0, 1.0], yaw: Math.PI, params: { radius: 0.6, width: 1.4, deck: 0.4 } },
    { type: 'ramp', pos: [4.2, 0, 5.2], yaw: Math.PI, params: { length: 0.9, width: 0.6, height: 0.18 } },
    { type: 'ramp', pos: [-9.5, FLOOR, 10.2], params: { length: 0.8, width: 0.55, height: 0.14 } },
    { type: 'ramp', pos: [0.8, 0, -3.6], yaw: -Math.PI / 2, params: { length: 1.1, width: 0.7, height: 0.24 } },
    { type: 'concretePipe', pos: [8.6, 0, -6.0] },
    { type: 'concretePipe', pos: [9.85, 0, -6.0] },
    { type: 'palletStack', pos: [-14.0, FLOOR, 12.2], params: { count: 2 } },
    { type: 'cableDrum', pos: [1.6, FLOOR, 12.3] },
    { type: 'tyreStack', pos: [-3.0, 0, -1.4], params: { count: 3 } },
    { type: 'tyreStack', pos: [-2.4, 0, -2.0], params: { count: 1 } },
    { type: 'boatTrailer', pos: [14.4, 0, -6.6], yaw: Math.PI / 2 },

    // loose things that move when you hit them
    ...[-0.6, 0.6, 1.8, 3.0, 4.2, 5.4].map((x) => ({ type: 'cone', pos: /** @type {Vec3} */ ([x, 0, 3.8]) })), // slalom
    { type: 'cone', pos: [-3.0, 0, -3.4] },
    { type: 'cone', pos: [-3.0, 0, -4.6] },
    { type: 'brick', pos: [1.6, 0, -5.6], yaw: 0.2 },
    { type: 'brick', pos: [1.85, 0, -5.55], yaw: 0.2 },
    { type: 'brick', pos: [1.72, 0.076, -5.58], yaw: 0.15 },
    { type: 'brick', pos: [2.4, 0, -6.2] },
    { type: 'brick', pos: [2.6, 0, -6.0], yaw: 1.2 },
    { type: 'plank', pos: [1.0, 0, -6.5], yaw: 0.15 },
    { type: 'plank', pos: [1.05, 0.035, -6.75], yaw: 0.22 },
    { type: 'soccerBall', pos: [3.4, 0, 0.6] },
    { type: 'footy', pos: [0.2, 0, 2.8], yaw: 0.6 },
    { type: 'tennisBall', pos: [2.9, 0, 2.3] },
    { type: 'tennisBall', pos: [2.1, 0, 2.6] },
    { type: 'tennisBall', pos: [2.7, 0, 1.2] },
    { type: 'cardboardBox', pos: [6.98, 0, 5.4] },
    { type: 'cardboardBox', pos: [7.42, 0, 5.4] },
    { type: 'cardboardBox', pos: [7.2, 0.3, 5.4], yaw: 0.1 },
    { type: 'cardboardBox', pos: [7.9, 0, 6.0], yaw: 0.4, params: { size: [0.5, 0.36, 0.4] } },
    { type: 'cardboardBox', pos: [6.6, 0, 6.1], yaw: -0.3, params: { size: [0.36, 0.26, 0.3] } },
    { type: 'bucket', pos: [7.3, 0, 6.5], params: { colour: 'red' } },
    { type: 'bucket', pos: [0.4, FLOOR, 11.6], params: { colour: 'blue' } },
    { type: 'plasticChair', pos: [-1.2, FLOOR, 11.2], yaw: Math.PI },
    { type: 'plasticChair', pos: [-3.6, FLOOR, 11.3], yaw: Math.PI + 0.3 },
    { type: 'esky', pos: [-1.0, FLOOR, 12.4], yaw: 0.2 },
    { type: 'jerryCan', pos: [11.6, FLOOR, 6.9], yaw: 0.4 },
    { type: 'wheelieBin', pos: [6.9, 0, 12.5], params: { lid: 'red' } },
    { type: 'wheelieBin', pos: [7.6, 0, 12.5], params: { lid: 'yellow' } },
    { type: 'wheelieBin', pos: [8.3, 0, 12.5], params: { lid: 'green' } },
    { type: 'tyre', pos: [7.6, 0, -4.4] },
    { type: 'tyre', pos: [8.5, 0, -3.8] },
  ],

  /**
   * Beyond the fences, for depth: [x, z, crown size, crown height] trees and
   * [x, z, width, depth, yaw] roofs. The north-west is kept low and open: it's
   * the sunset sky seen through the shed door in the main menu.
   */
  surroundings: {
    trees: /** @type {[number, number, number, number][]} */ ([
      [3.0, -16.5, 2.6, 4.4], [8.0, -18.5, 3.2, 5.0], [12.5, -15.5, 2.4, 4.0], [17.5, -17.5, 3.0, 4.6],
      [19.0, -9.0, 2.6, 4.2], [21.5, -2.5, 3.2, 4.8], [19.0, 4.0, 2.4, 4.0], [21.0, 10.0, 3.0, 4.6],
      [-12.0, 17.5, 3.0, 4.6], [-4.0, 16.5, 2.6, 4.2], [5.0, 18.0, 3.2, 5.0], [13.0, 16.0, 2.4, 4.0],
      [-18.5, 6.0, 2.8, 4.4], [-21.0, 11.0, 3.2, 5.0],
    ]),
    roofs: /** @type {[number, number, number, number, number][]} */ ([
      [9.0, -21.0, 10, 6, -0.05], [-21.5, 8.0, 7, 10, 0.02], [22.0, -2.0, 7, 9, 0], [-6.0, 20.5, 12, 7, 0.03],
    ]),
  },

  /** Buggies parked on the apron outside the shed, noses to the yard, ready to drive. */
  vehicles: /** @type {ParkedVehicle[]} */ ([
    { type: 'buggy', livery: 'orange', pos: [9.6, FLOOR, 7.4], yaw: WEST },
    { type: 'buggy', livery: 'blue', pos: [9.6, FLOOR, 8.1], yaw: WEST },
    { type: 'buggy', livery: 'green', pos: [9.6, FLOOR, 8.8], yaw: WEST },
    { type: 'buggy', livery: 'yellow', pos: [9.6, FLOOR, 9.5], yaw: WEST },
  ]),

  /** Where extra buggies appear when every parked one is taken (online, when the yard is busy). */
  spawnPoints: /** @type {SpawnPoint[]} */ ([
    { pos: [8.0, 0, 7.4], yaw: WEST }, { pos: [8.0, 0, 8.1], yaw: WEST }, { pos: [8.0, 0, 8.8], yaw: WEST },
    { pos: [8.0, 0, 9.5], yaw: WEST }, { pos: [8.0, 0, 6.7], yaw: WEST },
  ]),

  /** The main menu looks along the workbench and out of the shed door (camera and target in the shed's frame). */
  menuShot: {
    camera: /** @type {Vec3} */ ([0.27, 1.05, -0.76]),
    target: /** @type {Vec3} */ ([0.87, 0.965, -1.8]),
    /** Camera flights to and from the yard pass these points: just inside the roller door, then just outside (shed frame). */
    exit: /** @type {Vec3[]} */ ([[2.3, 1.65, -1.75], [2.2, 1.35, -3.4]]),
    /** Sun sparkling in the hedges seen through the door (world boxes), soft bokeh in the menu. */
    glints: /** @type {GlintArea[]} */ ([
      { min: [-14.9, 0.5, -12.0], max: [-14.4, 1.6, 3.2], count: 34 },
      { min: [-14.6, 0.5, -11.9], max: [-3.4, 1.5, -11.4], count: 18 },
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
      hemiIntensity: 0.55, envIntensity: 0.5, exposure: 1.0, fog: 0xc9dcec, fogDensity: 0.007,
    },
  }),
};
