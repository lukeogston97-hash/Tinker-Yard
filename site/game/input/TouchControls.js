// On-screen controls for phones: steer with the left thumb, throttle and
// brake with the right, buttons for the shortcuts. Multi-touch safe.
import { h } from '../ui/dom.js';
import { clamp } from '../core/math.js';

/** @typedef {import('../config/controls.js').ActionKey} ActionKey */

const STEER_RANGE = 64; // px of drag for full lock
const THROTTLE_RANGE = 70; // px of drag for full throttle

export class TouchControls {
  /** @param {HTMLElement} parent @param {(action: ActionKey) => void} onAction */
  constructor(parent, onAction) {
    this.steer = 0;
    this.throttle = 0;
    this.steerKnob = h('div', { class: 'touch-knob' });
    this.throttleKnob = h('div', { class: 'touch-knob' });
    this.steerPad = h('div', { class: 'touch-pad touch-steer', 'aria-label': 'Steering' }, h('span', { class: 'touch-label', text: 'Steer' }), this.steerKnob);
    this.throttlePad = h('div', { class: 'touch-pad touch-throttle', 'aria-label': 'Throttle and brake' }, h('span', { class: 'touch-label', text: 'Go / Brake' }), this.throttleKnob);
    const button = (/** @type {ActionKey} */ action, /** @type {string} */ label, /** @type {string} */ icon) =>
      h('button', { class: 'touch-button', type: 'button', 'aria-label': label, html: icon, on: { pointerdown: (/** @type {Event} */ e) => { e.preventDefault(); onAction(action); } } });
    this.buttons = h('div', { class: 'touch-buttons' },
      button('switchVehicle', 'Switch buggy', ICONS.switch),
      button('camera', 'Camera', ICONS.camera),
      button('reset', 'Reset buggy', ICONS.reset),
      button('pause', 'Menu', ICONS.pause),
    );
    this.root = h('div', { class: 'touch-controls', hidden: true }, this.steerPad, this.throttlePad, this.buttons);
    parent.appendChild(this.root);
    this.#pad(this.steerPad, this.steerKnob, (dx) => { this.steer = clamp(dx / STEER_RANGE, -1, 1); }, 'x');
    this.#pad(this.throttlePad, this.throttleKnob, (dy) => { this.throttle = clamp(-dy / THROTTLE_RANGE, -1, 1); }, 'y');
  }

  /**
   * One thumb pad: drag from wherever you put your thumb down.
   * @param {HTMLElement} pad @param {HTMLElement} knob @param {(d: number) => void} set @param {'x' | 'y'} axis
   */
  #pad(pad, knob, set, axis) {
    /** @type {number | null} */
    let id = null;
    let origin = 0;
    const range = axis === 'x' ? STEER_RANGE : THROTTLE_RANGE;
    const move = (/** @type {PointerEvent} */ e) => {
      if (e.pointerId !== id) return;
      const d = (axis === 'x' ? e.clientX : e.clientY) - origin;
      set(d);
      const c = clamp(d, -range, range);
      knob.style.transform = axis === 'x' ? `translateX(${c}px)` : `translateY(${c}px)`;
    };
    const end = (/** @type {PointerEvent} */ e) => {
      if (e.pointerId !== id) return;
      id = null;
      set(0);
      knob.style.transform = '';
      pad.classList.remove('active');
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      id = e.pointerId;
      origin = axis === 'x' ? e.clientX : e.clientY;
      try {
        pad.setPointerCapture(e.pointerId); // keep the drag even if the thumb slides off the pad
      } catch {
        // pointer already gone (or synthetic): the drag still works while over the pad
      }
      pad.classList.add('active');
      move(e);
    });
    pad.addEventListener('pointermove', move);
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
  }

  read() {
    return { throttle: this.throttle, steer: this.steer, brake: 0 };
  }

  /** @param {boolean} on */
  setVisible(on) {
    this.root.hidden = !on;
    if (!on) { this.steer = 0; this.throttle = 0; }
  }
}

const svg = (/** @type {string} */ d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  switch: svg('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  reset: svg('<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>'),
  pause: svg('<path d="M9 5v14M15 5v14"/>'),
};
