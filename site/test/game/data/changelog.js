// What's new, newest first. House format: + Added, ~ Improved, - Fixed.
// Every version bump in version.js gets an entry here (a test checks it).

/**
 * @typedef {{ version: string, date: string, title: string, added: string[], improved: string[], fixed: string[] }} ChangelogEntry
 * @type {ChangelogEntry[]}
 */
export const CHANGELOG = [
  {
    version: '0.0.2',
    date: '2026-12-09',
    title: 'A bigger yard',
    added: [
      'A bigger Backyard with room to drive: a dirt track with a berm, a quarter pipe, concrete pipes, a trampoline, a sandpit and a boat on its trailer',
      'Lots more to knock about, each with its real weight: balls, boxes, buckets, chairs, an esky, wheelie bins, tyres and more',
      'Crash sounds that match what you hit, tyre noise on every surface, and a jolt when you crash',
      'Dust kicked up on the dirt, sand and grass',
      'Feedback now goes straight to the workshop from inside the game',
      'Controls page in the in-game menu',
      'Add Tinkeryard to your phone\'s home screen to play it full screen',
    ],
    improved: [
      'New touch controls: slide anywhere on the left to steer, hold GO or BRAKE on the right',
      'Better models right across the yard: trees, hedges, the house, the shed and everything in the garden',
      'Shorter, thicker grass and a more natural dirt track',
      'Stays smooth on slower devices by easing the resolution when needed',
    ],
    fixed: [
      'Square flecks on the lawn up close',
    ],
  },
  {
    version: '0.0.1',
    date: '2026-12-09',
    title: 'Tinkeryard in your browser',
    added: [
      'Rebuilt from the ground up to run in the browser on PC and phone, no download',
      'The Backyard: lawn, patio, a dirt patch with rollers and a table top, ramps, pallets and the shed',
      'Four RC buggies parked outside the shed. Press Tab (or the switch button) to jump into any free one',
      'New menu in the shed, with Settings, What\'s new and Feedback',
      'Keyboard and touch controls, with chase, far and bumper cameras',
      'Graphics settings from Low to High, picked for your device automatically',
    ],
    improved: [
      'RC physics: real-scale suspension, grip that changes between grass, dirt and concrete, and a motor with proper top speed',
    ],
    fixed: [],
  },
];
