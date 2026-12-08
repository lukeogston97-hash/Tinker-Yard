// The seam between the game and wherever the yard is simulated.
//
// Stage 1 runs the yard on this device (LocalSession). Stage 2 adds an
// OnlineSession that talks to the yard server and keeps a local copy of the
// world in step with it. The rest of the game only ever uses this interface,
// so switching between the two is one line in App.

/**
 * @typedef {import('../sim/Simulation.js').Simulation} Simulation
 * @typedef {import('../sim/Vehicle.js').Vehicle} Vehicle
 * @typedef {import('../sim/Vehicle.js').Controls} Controls
 *
 * @typedef {object} Session
 * @property {Simulation} world the yard as this device sees it, for drawing
 * @property {string} playerId
 * @property {boolean} live true when other people share the yard
 * @property {() => Promise<void>} start get the yard ready (settle it here, or connect and download it)
 * @property {() => Vehicle} join get into a free buggy (a spare appears if none are free)
 * @property {() => void} leave park whatever you're driving, right where it is
 * @property {() => Vehicle | undefined} switchVehicle move to the next free buggy
 * @property {() => void} resetVehicle flip your buggy back onto its wheels
 * @property {(controls: Controls) => void} setControls
 * @property {() => Vehicle | undefined} vehicle what you're driving, if anything
 * @property {(elapsed: number) => number} update advance by real seconds; returns the render blend (0..1)
 */

export {};
