// Who this device is. No sign-in: a random id is made the first time and kept
// on the device, so your yard stuff stays yours between visits.
import { safeStorage } from './Settings.js';

const PLAYER_KEY = 'tinkeryard.player';
const SEEN_VERSION_KEY = 'tinkeryard.seenVersion';

/** @param {Pick<Storage, 'getItem' | 'setItem'>} [storage] */
export function playerId(storage = safeStorage()) {
  let id = storage.getItem(PLAYER_KEY);
  if (!id || !/^[\w-]{8,64}$/.test(id)) {
    id = globalThis.crypto?.randomUUID?.() ?? `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    storage.setItem(PLAYER_KEY, id);
  }
  return id;
}

/** True until What's new has been opened on this version. @param {string} version */
export function hasUnseenNews(version, storage = safeStorage()) {
  return storage.getItem(SEEN_VERSION_KEY) !== version;
}

/** @param {string} version */
export function markNewsSeen(version, storage = safeStorage()) {
  storage.setItem(SEEN_VERSION_KEY, version);
}
