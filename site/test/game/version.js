// Version shown in the menu. Major.Minor.Patch, with 1.0.0 as the full game.
// Bump it with every test build, and add the matching entry to data/changelog.js.
export const GAME_NAME = 'Tinkeryard';
export const VERSION = '0.0.2';

/**
 * 'test' when running from the /test link, otherwise 'release'.
 * @param {string} pathname
 * @returns {'test' | 'release'}
 */
export function channelFor(pathname) {
  return /\/test(\/|$)/.test(pathname) ? 'test' : 'release';
}
