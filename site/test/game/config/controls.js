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

/** Short list shown in the corner when you start driving on a keyboard. */
export const CONTROL_HINTS = [
  ['W A S D', 'Drive'],
  ['Space', 'Brake'],
  ['Tab', 'Switch buggy'],
  ['V', 'Camera'],
  ['R', 'Reset'],
  ['Esc', 'Menu'],
];

/** The Controls panel. Each entry: keys (any one works; Up, Down, Left and Right are the arrow keys), then what they do. */
export const KEYBOARD_HELP = /** @type {[string[], string][]} */ ([
  [['W', 'Up'], 'Drive'],
  [['S', 'Down'], 'Brake, then reverse'],
  [['A', 'D', 'Left', 'Right'], 'Steer'],
  [['Space'], 'Handbrake'],
  [['Tab'], 'Next free buggy'],
  [['V'], 'Change camera'],
  [['R'], 'Flip back onto its wheels'],
  [['Esc', 'P'], 'Menu'],
]);

/** The Controls panel on phones and tablets. */
export const TOUCH_HELP = /** @type {[string, string][]} */ ([
  ['Left side', 'Put a thumb down anywhere and slide to steer'],
  ['GO', 'Hold to drive'],
  ['BRAKE', 'Hold to brake, keep holding to reverse'],
  ['Top right', 'Next buggy, camera, flip back over, menu'],
]);
