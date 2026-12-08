// What's new, newest first. House format: + Added, ~ Improved, - Fixed.
// Every version bump in version.js gets an entry here (a test checks it).

/**
 * @typedef {{ version: string, date: string, title: string, added: string[], improved: string[], fixed: string[] }} ChangelogEntry
 * @type {ChangelogEntry[]}
 */
export const CHANGELOG = [
  {
    version: '0.3.0',
    date: '2026-12-08',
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
