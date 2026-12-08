// The loading screen. Its markup is in index.html so it paints instantly; this
// moves the progress bar, shows start-up problems and fades it away.
import { h } from './dom.js';

export class Loading {
  /** @param {HTMLElement} el the #loading element */
  constructor(el) {
    this.el = el;
    this.fill = /** @type {HTMLElement} */ (el.querySelector('.loading-fill'));
    this.text = /** @type {HTMLElement} */ (el.querySelector('.loading-text'));
  }

  /** @param {string} text @param {number} progress 0..1 */
  set(text, progress) {
    this.text.textContent = text;
    this.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, progress))})`;
  }

  /** Shows why the game could not start. @param {string} title @param {string} detail */
  fail(title, detail) {
    this.el.classList.add('failed');
    this.text.replaceChildren(
      h('strong', { class: 'loading-error-title', text: title }),
      h('span', { class: 'loading-error-detail', text: detail }),
      h('button', { class: 'button-primary', type: 'button', text: 'Try again', on: { click: () => location.reload() } }),
    );
  }

  /** Fades out and removes itself. */
  async done() {
    this.set('Ready', 1);
    this.el.classList.add('done');
    await new Promise((resolve) => setTimeout(resolve, 650));
    this.el.remove();
  }
}
