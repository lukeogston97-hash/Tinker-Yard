// Copied from the AR game (site/ar) for the look test. The real game gets its own copy in site/test/game/sim.
// Rock crawler, 1:10 scale. All numbers are real-world metres, kilograms, newtons.
// The car's own axes: +X is its left side, +Y is up, +Z is forwards.
// The "chassis frame" origin sits midway between the two axle centres at normal ride height.

export const CRAWLER_SPEC = {
  wheelRadius: 0.058,
  wheelWidth: 0.046,
  rimRadius: 0.031,
  wheelbase: 0.313,
  track: 0.224,
  kingpinInset: 0.02, // steering pivot sits this far inboard of the wheel centre

  mass: { chassis: 1.9, axle: 0.32, knuckle: 0.05, wheel: 0.13 },
  chassisCom: [0, 0.03, 0.012], // low and slightly forward, like a crawler with the battery up front
  chassisInertia: [0.0215, 0.0246, 0.0051], // pitch, yaw, roll (kg m^2)
  solverInertia: 8e-4, // extra spin-axis inertia on axle housings and knuckles (keeps the physics solver well-behaved)

  // Coil-over shocks. Positions are for the front-left corner; other corners are mirrored.
  // upper: on the chassis (chassis frame). lower: on the axle (axle frame, origin at axle centre).
  shock: { upper: [0.062, 0.118, 0.112], lower: [0.072, 0.012, 0], bump: 0.026, droop: 0.03 },
};

// Things worth tuning by feel. The in-game tuning panel edits a copy of this.
export const CRAWLER_TUNE = {
  springRate: 450, // N/m per shock
  damping: 16, // N s/m per shock
  stopRate: 9000, // bump/droop stop stiffness
  stopDamping: 45,

  maxSpeed: 1.0, // m/s forwards at full stick
  reverseSpeed: 0.7,
  accel: 2.5, // how fast the speed controller ramps up (m/s^2)
  brake: 6.0, // and down
  wheelTorque: 3.0, // N m available at each wheel (a geared-down crawler runs out of grip before torque)
  motorGain: 50, // how hard each wheel motor holds its target speed (N m s/rad)

  steerMax: 0.66, // rad at the wheels (about 38 degrees)
  steerRate: 3.2, // rad/s servo speed
  steerStiffness: 30,
  steerDamping: 0.6,
  steerTorque: 2.5,

  tyreGrip: 1.05, // 1.05 climbs a ledge just over hub height; much above 1.1 it will climb almost anything
};
