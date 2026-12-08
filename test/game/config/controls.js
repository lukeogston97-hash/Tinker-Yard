// Keyboard bindings, by KeyboardEvent.code so they work on any layout.

/** @typedef {'throttle' | 'reverse' | 'left' | 'right' | 'brake'} AxisKey */
/** @typedef {'switchVehicle' | 'camera' | 'reset' | 'pause'} ActionKey */

/** @type {Record<AxisKey | ActionKey, string[]>} */
export const KEY_BINDINGS = {
  throttle: ['KeyW', 'ArrowUp'],
  reverse: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  brake: ['Space'],
  switchVehicle: ['Tab'],
  camera: ['KeyV'],
  reset: ['KeyR'],
  pause: ['Escape', 'KeyP'],
};

/** Shown in the HUD and How to play. */
export const CONTROL_HINTS = [
  ['W A S D', 'Drive'],
  ['Space', 'Brake'],
  ['Tab', 'Switch buggy'],
  ['V', 'Camera'],
  ['R', 'Reset'],
  ['Esc', 'Menu'],
];
