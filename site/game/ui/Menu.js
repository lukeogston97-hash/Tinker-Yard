// The main menu, laid over the live view of the shed (see the approved design).
import { h, ARROW } from './dom.js';

/**
 * @typedef {{ onPlay: () => void, onSettings: () => void, onWhatsNew: () => void, onFeedback: () => void }} MenuHandlers
 * @typedef {{ version: string, channel: 'test' | 'release', yardName: string, live: boolean, hasNews: boolean }} MenuInfo
 */

export class Menu {
  /** @param {HTMLElement} parent @param {MenuHandlers} handlers @param {MenuInfo} info */
  constructor(parent, handlers, info) {
    this.newsDot = h('span', { class: 'news-dot', title: 'New', hidden: !info.hasNews });
    this.play = h('button', { class: 'menu-play', type: 'button', on: { click: handlers.onPlay } },
      h('span', { class: 'menu-play-bar', 'aria-hidden': 'true' }), 'Play', h('span', { class: 'menu-play-arrow', html: ARROW }));
    this.nav = h('nav', { class: 'menu-nav', 'aria-label': 'Main menu', on: { keydown: (/** @type {KeyboardEvent} */ e) => this.#arrowKeys(e) } },
      this.play,
      h('div', { class: 'menu-rule', 'aria-hidden': 'true' }),
      h('button', { class: 'menu-item', type: 'button', text: 'Settings', on: { click: handlers.onSettings } }),
      h('button', { class: 'menu-item', type: 'button', on: { click: handlers.onWhatsNew } }, "What's new", this.newsDot),
      h('button', { class: 'menu-item', type: 'button', text: 'Feedback', on: { click: handlers.onFeedback } }),
    );
    this.status = h('div', { class: 'menu-status' });
    this.root = h('section', { class: 'menu', 'aria-label': 'Tinkeryard', hidden: true },
      h('div', { class: 'menu-scrim', 'aria-hidden': 'true' }),
      h('div', { class: 'menu-column' },
        h('h1', { class: 'wordmark', text: 'TINKERYARD' }),
        h('p', { class: 'tagline' }, h('span', { class: 'tagline-rule', 'aria-hidden': 'true' }), 'RC physics playground'),
        this.nav,
      ),
      h('div', { class: 'tape menu-version', text: `V${info.version} · ${info.channel === 'test' ? 'TEST BUILD' : 'RELEASE'}` }),
      this.status,
    );
    this.setStatus(info.live, info.yardName);
    parent.appendChild(this.root);
  }

  show() {
    this.root.hidden = false;
    void this.root.offsetWidth; // start the fade from hidden
    this.root.classList.add('visible');
    this.play.focus({ preventScroll: true });
  }

  hide() {
    this.root.classList.remove('visible');
    this.root.hidden = true;
  }

  get visible() {
    return !this.root.hidden;
  }

  /** @param {boolean} on */
  setNews(on) {
    this.newsDot.hidden = !on;
  }

  /** "LIVE · THE BACKYARD" when the yard is online, otherwise single player. @param {boolean} live @param {string} yardName */
  setStatus(live, yardName) {
    this.status.classList.toggle('live', live);
    this.status.replaceChildren(h('span', { class: 'status-dot', 'aria-hidden': 'true' }), live ? `Live · ${yardName}` : `${yardName} · Single player`);
  }

  /** Up and down arrows move between menu buttons. @param {KeyboardEvent} e */
  #arrowKeys(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = [...this.nav.querySelectorAll('button')];
    const at = buttons.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    const next = buttons[(at + (e.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length];
    e.preventDefault();
    next?.focus();
  }
}
