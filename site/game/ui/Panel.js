// A modal panel (Settings, What's new, Feedback): label-tape title, close
// button, Esc to close, focus kept inside while open.
import { h, CLOSE } from './dom.js';

export class Panel {
  /** @param {HTMLElement} parent @param {string} title */
  constructor(parent, title) {
    this.body = h('div', { class: 'panel-body' });
    this.closeButton = h('button', { class: 'panel-close', type: 'button', 'aria-label': 'Close', html: CLOSE, on: { click: () => this.close() } });
    this.card = h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('header', { class: 'panel-head' }, h('h2', { class: 'tape panel-title', text: title.toUpperCase() }), this.closeButton),
      this.body,
    );
    this.root = h('div', { class: 'panel-overlay', hidden: true, on: { pointerdown: (/** @type {PointerEvent} */ e) => { if (e.target === this.root) this.close(); } } }, this.card);
    parent.appendChild(this.root);
    /** @type {(() => void) | null} */
    this.onClose = null;
    /** @type {Element | null} */
    this.returnFocus = null;
    this.onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); }
    };
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open() {
    this.returnFocus = document.activeElement;
    this.render();
    this.root.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
    this.closeButton.focus({ preventScroll: true });
  }

  close() {
    if (!this.isOpen) return;
    this.root.hidden = true;
    window.removeEventListener('keydown', this.onKey, true);
    if (this.returnFocus instanceof HTMLElement) this.returnFocus.focus({ preventScroll: true });
    this.onClose?.();
  }

  /** Subclasses fill this.body. */
  render() {}
}
