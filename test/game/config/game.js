// Game-wide settings that aren't about one vehicle, prop or the map.

/** @typedef {'chase' | 'far' | 'bumper'} DriveCamera */

export const GAME = {
  /** Where the Feedback panel sends people until in-game feedback arrives. */
  feedbackUrl: 'https://rustybolt-labs.itch.io/tinkeryard',

  /** V (or the camera button) cycles through these, in this order. */
  cameras: /** @type {DriveCamera[]} */ (['chase', 'far', 'bumper']),

  /** Seconds for each camera move and lighting change. */
  transitions: {
    menuToPlay: 1.8, // out of the shed and down behind your buggy
    playToMenu: 1.4,
    switchVehicle: 0.7,
    lighting: 1.8,
  },

  /** Shadow area around the bench in the menu, metres (tight = crisp). */
  menuShadowRange: 3.2,
};
