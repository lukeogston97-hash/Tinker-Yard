// On-screen controls for phones and tablets, like an RC transmitter:
// - left half of the screen steers: put a thumb down anywhere and slide sideways
// - right side has two pedals: GO, and BRAKE (which reverses once stopped)
// - small buttons along the top for switching buggy, camera, reset and the menu
// Multi-touch safe: every control tracks its own finger.
import { h } from '../ui/dom.js';
import { clamp } from '../core/math.js';

/** @typedef {import('../config/controls.js').ActionKey} ActionKey */

const STEER_RANGE = 60; // px of slide for full lock
const DEAD_ZONE = 0.06; // share of the range that still counts as straight ahead

const svg = (/** @type {string} */ d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  switch: svg('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  reset: svg('<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>'),
  pause: svg('<path d="M9 5v14M15 5v14"/>'),
  up: svg('<path d="M6 15l6-6 6 6"/>'),
  down: svg('<path d="M6 9l6 6 6-6"/>'),
};

/** A short buzz on phones that support it. */
const buzz = () => { try { navigator.vibrate?.(8); } catch { /* not allowed here */ } };

export class TouchControls {
  /** @param {HTMLElement} parent @param {(action: ActionKey) => void} onAction */
  constructor(parent, onAction) {
    /** -1 (left) .. 1 (right) */
    this.steer = 0;
    /** True while a thumb is on the steering side. */
    this.steering = false;
    this.go = false;
    this.brake = false;

    this.knob = h('div', { class: 'touch-knob' });
    this.ring = h('div', { class: 'touch-ring', hidden: true }, this.knob);
    this.zone = h('div', { class: 'touch-steer-zone', 'aria-label': 'Steering: slide left or right' },
      h('div', { class: 'touch-steer-hint' }, h('span', { class: 'touch-arrow', text: '‹' }), 'Steer', h('span', { class: 'touch-arrow', text: '›' })),
      this.ring,
    );
    this.goPedal = h('div', { class: 'touch-pedal touch-go', role: 'button', 'aria-label': 'Go' }, h('span', { html: ICONS.up }), h('span', { class: 'touch-pedal-label', text: 'GO' }));
    this.brakePedal = h('div', { class: 'touch-pedal touch-brake', role: 'button', 'aria-label': 'Brake and reverse' }, h('span', { class: 'touch-pedal-label', text: 'BRAKE' }), h('span', { html: ICONS.down }));
    const button = (/** @type {ActionKey} */ action, /** @type {string} */ label, /** @type {string} */ icon) =>
      h('button', { class: 'touch-button', type: 'button', 'aria-label': label, html: icon, on: { pointerdown: (/** @type {Event} */ e) => { e.preventDefault(); buzz(); onAction(action); } } });
    this.buttons = h('div', { class: 'touch-buttons' },
      button('switchVehicle', 'Switch buggy', ICONS.switch),
      button('camera', 'Camera', ICONS.camera),
      button('reset', 'Reset buggy', ICONS.reset),
      button('pause', 'Menu', ICONS.pause),
    );
    this.root = h('div', { class: 'touch-controls', hidden: true }, this.zone, this.brakePedal, this.goPedal, this.buttons);
    parent.appendChild(this.root);

    this.#steering();
    this.#pedal(this.goPedal, (down) => { this.go = down; });
    this.#pedal(this.brakePedal, (down) => { this.brake = down; });
  }

  /** Slide sideways from wherever the thumb lands. */
  #steering() {
    /** @type {number | null} */
    let id = null;
    let originX = 0;
    let zoneLeft = 0;
    const move = (/** @type {PointerEvent} */ e) => {
      if (e.pointerId !== id) return;
      // Floating centre: slide past full lock and the centre follows your thumb,
      // so steering back the other way is always a short slide.
      if (e.clientX - originX > STEER_RANGE) originX = e.clientX - STEER_RANGE;
      else if (e.clientX - originX < -STEER_RANGE) originX = e.clientX + STEER_RANGE;
      const dx = e.clientX - originX;
      const x = dx / STEER_RANGE;
      this.steer = Math.sign(x) * clamp((Math.abs(x) - DEAD_ZONE) / (1 - DEAD_ZONE), 0, 1);
      this.ring.style.left = `${originX - zoneLeft}px`;
      this.knob.style.transform = `translateX(${dx}px)`;
    };
    const end = (/** @type {PointerEvent} */ e) => {
      if (e.pointerId !== id) return;
      id = null;
      this.steering = false;
      this.steer = 0;
      this.ring.hidden = true;
      this.knob.style.transform = '';
      this.zone.classList.remove('active');
    };
    this.zone.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId;
      this.steering = true;
      originX = e.clientX;
      capture(this.zone, e.pointerId);
      const box = this.zone.getBoundingClientRect();
      zoneLeft = box.left;
      this.ring.style.top = `${e.clientY - box.top}px`;
      this.ring.hidden = false;
      this.zone.classList.add('active');
      move(e);
    });
    this.zone.addEventListener('pointermove', move);
    this.zone.addEventListener('pointerup', end);
    this.zone.addEventListener('pointercancel', end);
  }

  /** A pedal is held while any finger is on it. @param {HTMLElement} el @param {(down: boolean) => void} set */
  #pedal(el, set) {
    /** @type {Set<number>} */
    const fingers = new Set();
    const update = () => { set(fingers.size > 0); el.classList.toggle('active', fingers.size > 0); };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fingers.add(e.pointerId);
      capture(el, e.pointerId);
      if (fingers.size === 1) buzz();
      update();
    });
    const lift = (/** @type {PointerEvent} */ e) => { fingers.delete(e.pointerId); update(); };
    el.addEventListener('pointerup', lift);
    el.addEventListener('pointercancel', lift);
  }

  /** Throttle is -1 (brake, then reverse), 0 or 1; both pedals at once brakes. */
  read() {
    return { throttle: this.brake ? -1 : this.go ? 1 : 0, steer: this.steer, brake: 0 };
  }

  /** @param {boolean} on */
  setVisible(on) {
    this.root.hidden = !on;
    if (!on) {
      this.steer = 0;
      this.steering = false;
      this.go = false;
      this.brake = false;
      this.ring.hidden = true;
      this.zone.classList.remove('active');
      this.goPedal.classList.remove('active');
      this.brakePedal.classList.remove('active');
    }
  }
}

/** Keeps a drag going even if the finger slides off the control. @param {HTMLElement} el @param {number} pointerId */
function capture(el, pointerId) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // pointer already gone (or synthetic): the control still works while touched
  }
}
