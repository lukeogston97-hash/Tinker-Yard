// Keyboard driving and shortcuts, by physical key position (KeyboardEvent.code).
import { KEY_BINDINGS } from '../config/controls.js';

/** @typedef {import('../config/controls.js').ActionKey} ActionKey */

const ACTIONS = /** @type {ActionKey[]} */ (['switchVehicle', 'camera', 'reset', 'pause']);

export class KeyboardInput {
  /** @param {(action: ActionKey) => void} onAction */
  constructor(onAction) {
    /** @type {Set<string>} */
    this.down = new Set();
    this.enabled = false;
    /** @type {Map<string, ActionKey>} */
    this.actionByCode = new Map();
    for (const action of ACTIONS) for (const code of KEY_BINDINGS[action]) this.actionByCode.set(code, action);
    const driving = new Set([...KEY_BINDINGS.throttle, ...KEY_BINDINGS.reverse, ...KEY_BINDINGS.left, ...KEY_BINDINGS.right, ...KEY_BINDINGS.brake, 'Tab']);

    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (driving.has(e.code)) e.preventDefault(); // no scrolling or focus jumps while driving
      this.down.add(e.code);
      const action = this.actionByCode.get(e.code);
      if (!action) return;
      e.preventDefault(); // handled: nothing else should act on this key press
      if (!e.repeat) onAction(action);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
  }

  /** @param {(keyof typeof KEY_BINDINGS)} name */
  #held(name) {
    return KEY_BINDINGS[name].some((code) => this.down.has(code));
  }

  /** Raw digital axes. */
  read() {
    return {
      throttle: (this.#held('throttle') ? 1 : 0) - (this.#held('reverse') ? 1 : 0),
      steer: (this.#held('right') ? 1 : 0) - (this.#held('left') ? 1 : 0),
      brake: this.#held('brake') ? 1 : 0,
    };
  }

  /** @param {boolean} on */
  setEnabled(on) {
    this.enabled = on;
    if (!on) this.down.clear();
  }
}
