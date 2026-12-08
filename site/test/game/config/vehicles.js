// Vehicle definitions. Everything about how a vehicle drives lives here, so
// tuning or adding a vehicle never means touching the simulation code.
// Units: metres, kilograms, seconds, newtons. Vehicle local frame: +X forward,
// +Y up, +Z to the right.

/**
 * @typedef {[number, number, number]} Vec3
 * @typedef {{ pos: Vec3, steer: boolean, drive: boolean }} WheelMount
 * @typedef {{
 *   label: string,
 *   model: string,
 *   mass: number,
 *   centerOfMass: Vec3,
 *   colliders: { half: Vec3, pos: Vec3 }[],
 *   wheel: { radius: number, width: number, restLength: number, maxTravel: number,
 *            stiffness: number, compression: number, relaxation: number,
 *            maxForce: number, grip: number, sideStiffness: number },
 *   wheels: WheelMount[],
 *   drive: { force: number, topSpeed: number, reverseForce: number, reverseTopSpeed: number,
 *            brake: number, coastBrake: number },
 *   steering: { lock: number, highSpeedLock: number, rate: number },
 * }} VehicleType
 */

/** @type {Record<string, VehicleType>} */
export const VEHICLE_TYPES = {
  buggy: {
    label: 'RC buggy',
    model: 'buggy',
    mass: 1.9,
    centerOfMass: [0, -0.028, 0],
    colliders: [
      { half: [0.18, 0.018, 0.07], pos: [0, -0.036, 0] }, // chassis tub
      { half: [0.155, 0.03, 0.068], pos: [0, 0.012, 0] }, // body shell, takes the hit in a roll
    ],
    wheel: {
      radius: 0.056,
      width: 0.045,
      restLength: 0.04,
      maxTravel: 0.035,
      stiffness: 200, // per kg of chassis, so about 12 mm of sag at rest
      compression: 6,
      relaxation: 8,
      maxForce: 200,
      grip: 1.2,
      sideStiffness: 1,
    },
    wheels: [
      { pos: [0.145, 0, -0.124], steer: true, drive: true }, // front left
      { pos: [0.145, 0, 0.124], steer: true, drive: true }, // front right
      { pos: [-0.145, 0, -0.124], steer: false, drive: true }, // rear left
      { pos: [-0.145, 0, 0.124], steer: false, drive: true }, // rear right
    ],
    drive: {
      force: 3.6, // per driven wheel at a standstill
      topSpeed: 11, // m/s, about 40 km/h
      reverseForce: 2.2,
      reverseTopSpeed: 4,
      brake: 0.2,
      coastBrake: 0.006,
    },
    steering: { lock: 0.42, highSpeedLock: 0.17, rate: 4 },
  },
};

/**
 * Paint schemes. Colours are 0xRRGGBB.
 * @typedef {{ label: string, base: number, stripe: number, lower: number, accent: number }} Livery
 * @type {Record<string, Livery>}
 */
export const LIVERIES = {
  orange: { label: 'Orange', base: 0xf2f0ea, stripe: 0xff6a13, lower: 0x23262b, accent: 0xff6a13 },
  blue: { label: 'Blue', base: 0xeef1f4, stripe: 0x1f6fd6, lower: 0x1c2330, accent: 0x2b86ff },
  green: { label: 'Green', base: 0xeef0e8, stripe: 0x2f9e44, lower: 0x1f2a22, accent: 0x3cc35a },
  yellow: { label: 'Yellow', base: 0x25282d, stripe: 0xf2b01e, lower: 0x121417, accent: 0xf2b01e },
};

/** Earth gravity, used for ride height and anywhere else that needs it. */
export const GRAVITY = 9.81;

/**
 * Height of the chassis origin above flat ground once the suspension has settled.
 * @param {VehicleType} type
 */
export function restRideHeight(type) {
  const sag = GRAVITY / (type.wheels.length * type.wheel.stiffness);
  return type.wheel.radius + type.wheel.restLength - sag;
}
