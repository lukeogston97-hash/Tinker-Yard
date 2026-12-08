// Merges keyboard and touch into one set of driving controls plus shortcut
// actions. Keyboard steering is eased in and out so digital keys feel analogue.
import { Emitter } from '../core/Emitter.js';
import { approach } from '../core/math.js';
import { KeyboardInput } from './Keyboard.js';
import { TouchControls } from './TouchControls.js';

/** @typedef {import('../config/controls.js').ActionKey} ActionKey */
/** @typedef {import('../sim/Vehicle.js').Controls} Controls */

const STEER_IN = 4.5; // per second, towards full lock
const STEER_OUT = 7; // per second, back to centre
const THROTTLE_RATE = 6;

/** @extends {Emitter<{ action: ActionKey }>} */
export class Input extends Emitter {
  /** @param {HTMLElement} uiRoot @param {boolean} touch show on-screen controls */
  constructor(uiRoot, touch) {
    super();
    this.keyboard = new KeyboardInput((a) => this.emit('action', a));
    this.touch = touch ? new TouchControls(uiRoot, (a) => this.emit('action', a)) : null;
    /** @type {Controls} */
    this.controls = { throttle: 0, steer: 0, brake: 0 };
    this.active = false;
  }

  /** Driving controls are live only while playing. @param {boolean} on */
  setActive(on) {
    this.active = on;
    this.keyboard.setEnabled(on);
    this.touch?.setVisible(on);
    if (!on) Object.assign(this.controls, { throttle: 0, steer: 0, brake: 0 });
  }

  /** @param {number} dt @returns {Controls} */
  update(dt) {
    if (!this.active) return this.controls;
    const k = this.keyboard.read();
    const t = this.touch?.read();
    const c = this.controls;
    if (this.touch?.steering && t) {
      c.steer = t.steer; // a thumb is already analogue
    } else {
      const rate = k.steer === 0 || Math.sign(k.steer) !== Math.sign(c.steer) ? STEER_OUT : STEER_IN;
      c.steer = approach(c.steer, k.steer, rate * dt);
    }
    // Keys and pedals are on or off, so the motor is eased in and out for both.
    const throttle = t && t.throttle !== 0 ? t.throttle : k.throttle;
    c.throttle = approach(c.throttle, throttle, THROTTLE_RATE * dt);
    c.brake = Math.max(k.brake, t?.brake ?? 0);
    return c;
  }
}
