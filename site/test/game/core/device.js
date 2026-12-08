// What kind of device are we on? Used to pick controls and default graphics.

/** True when the main pointer is a finger (phones, tablets), not on touchscreen laptops. @returns {boolean} */
export function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}

/**
 * Best default graphics quality for this device.
 * @returns {'low' | 'medium' | 'high'}
 */
export function recommendedQuality() {
  if (typeof navigator === 'undefined') return 'high';
  const nav = /** @type {Navigator & { deviceMemory?: number }} */ (navigator);
  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 4;
  if (isTouchDevice()) return memory <= 3 || cores <= 4 ? 'low' : 'medium';
  return memory <= 4 ? 'medium' : 'high';
}
