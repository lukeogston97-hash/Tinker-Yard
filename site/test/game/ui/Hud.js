// In-game overlay: which buggy you're in, speed, control hints, the in-game
// menu (Esc), short messages and the optional frame-rate readout.
import { h } from './dom.js';
import { CONTROL_HINTS } from '../config/controls.js';

/** @typedef {import('../core/Settings.js').SpeedUnits} SpeedUnits */

const MS_TO = { kmh: 3.6, mph: 2.23694 };

export class Hud {
  /**
   * @param {HTMLElement} parent
   * @param {{ touch: boolean, onResume: () => void, onControls: () => void, onSettings: () => void, onMainMenu: () => void }} opts
   */
  constructor(parent, opts) {
    this.vehicle = h('div', { class: 'tape hud-vehicle' });
    this.speedValue = h('span', { class: 'hud-speed-value', text: '0' });
    this.speedUnit = h('span', { class: 'hud-speed-unit', text: 'KM/H' });
    this.toastEl = h('div', { class: 'hud-toast', role: 'status', 'aria-live': 'polite' });
    this.fps = h('div', { class: 'hud-fps', hidden: true });
    this.hints = h('ul', { class: 'hud-hints', hidden: opts.touch },
      ...CONTROL_HINTS.map(([keys, what]) => h('li', {}, h('kbd', { text: keys }), what)));
    this.pause = h('div', { class: 'pause', hidden: true, role: 'dialog', 'aria-label': 'Menu' },
      h('div', { class: 'pause-card' },
        h('h2', { class: 'pause-title', text: 'MENU' }),
        h('button', { class: 'menu-item pause-resume', type: 'button', text: 'Resume', on: { click: opts.onResume } }),
        h('button', { class: 'menu-item', type: 'button', text: 'Controls', on: { click: opts.onControls } }),
        h('button', { class: 'menu-item', type: 'button', text: 'Settings', on: { click: opts.onSettings } }),
        h('button', { class: 'menu-item', type: 'button', text: 'Main menu', on: { click: opts.onMainMenu } }),
      ),
    );
    this.root = h('div', { class: 'hud', hidden: true },
      this.vehicle,
      h('div', { class: 'hud-speed' }, this.speedValue, this.speedUnit),
      this.hints, this.toastEl, this.pause,
      h('div', { class: 'rotate-hint', text: 'Turn your phone sideways to drive' }),
    );
    parent.append(this.root, this.fps);
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.toastTimer = undefined;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.hintTimer = undefined;
    this.fpsFrames = 0;
    this.fpsTime = 0;
  }

  /** @param {string} name e.g. 'Buggy · Orange' */
  show(name) {
    this.root.hidden = false;
    this.setVehicle(name);
    this.hints.classList.remove('faded');
    clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => this.hints.classList.add('faded'), 9000);
  }

  hide() {
    this.root.hidden = true;
    this.showPause(false);
  }

  /** @param {string} name */
  setVehicle(name) {
    this.vehicle.textContent = name.toUpperCase();
  }

  /** @param {number} metresPerSecond @param {SpeedUnits} units */
  setSpeed(metresPerSecond, units) {
    this.speedValue.textContent = String(Math.round(Math.abs(metresPerSecond) * MS_TO[units]));
    this.speedUnit.textContent = units === 'kmh' ? 'KM/H' : 'MPH';
  }

  /** @param {string} text @param {number} [ms] */
  toast(text, ms = 2200) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('visible'), ms);
  }

  /** The in-game menu. Control hints come back with it, then fade again. @param {boolean} on */
  showPause(on) {
    this.pause.hidden = !on;
    clearTimeout(this.hintTimer);
    if (on) {
      this.hints.classList.remove('faded');
      /** @type {HTMLButtonElement} */ (this.pause.querySelector('.pause-resume'))?.focus({ preventScroll: true });
    } else {
      this.hintTimer = setTimeout(() => this.hints.classList.add('faded'), 4000);
    }
  }

  get paused() {
    return !this.pause.hidden;
  }

  /** @param {boolean} on */
  setFpsVisible(on) {
    this.fps.hidden = !on;
  }

  /** Call every frame; updates the readout twice a second. @param {number} dt @param {{ calls: number, triangles: number }} info */
  tickFps(dt, info) {
    if (this.fps.hidden) return;
    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      const fps = this.fpsFrames / this.fpsTime;
      this.fps.textContent = `${Math.round(fps)} FPS · ${(1000 / fps).toFixed(1)} ms · ${info.calls} draws`;
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
  }
}
