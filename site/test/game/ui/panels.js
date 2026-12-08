// The menu panels: Settings, Controls, What's new and Feedback. Each owns its
// content; Panel provides the frame.
import { Panel } from './Panel.js';
import { h, ARROW } from './dom.js';
import { QUALITY_PRESETS } from '../config/quality.js';
import { KEYBOARD_HELP, TOUCH_HELP } from '../config/controls.js';
import { GAME } from '../config/game.js';
import { CHANGELOG } from '../data/changelog.js';

/**
 * @typedef {import('../core/Settings.js').Settings} Settings
 * @typedef {{ version: string, channel: string, device: string, quality: string, screen: string, player: string }} FeedbackInfo
 */

const arrowKey = (/** @type {number} */ turn) => `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="transform: rotate(${turn}deg)"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`;
/** @type {Record<string, string>} key caps drawn as arrows */
const ARROW_KEYS = { Up: arrowKey(0), Right: arrowKey(90), Down: arrowKey(180), Left: arrowKey(270) };

/**
 * Row of mutually exclusive buttons bound to one setting.
 * @param {string} label @param {{ value: string, text: string }[]} options @param {string} current @param {(value: string) => void} pick
 */
function segmented(label, options, current, pick) {
  const id = `seg-${label.toLowerCase().replace(/\W+/g, '-')}`;
  const buttons = options.map((o) => h('button', {
    type: 'button', class: 'seg-option', text: o.text, 'aria-pressed': String(o.value === current),
    on: { click: () => { pick(o.value); for (const b of buttons) b.setAttribute('aria-pressed', String(b === buttons[options.indexOf(o)])); } },
  }));
  return h('div', { class: 'setting' }, h('span', { class: 'setting-label', id, text: label }), h('div', { class: 'seg', role: 'group', 'aria-labelledby': id }, ...buttons));
}

export class SettingsPanel extends Panel {
  /** @param {HTMLElement} parent @param {Settings} settings @param {() => 'low' | 'medium' | 'high'} recommended */
  constructor(parent, settings, recommended) {
    super(parent, 'Settings');
    this.settings = settings;
    this.recommended = recommended;
  }

  render() {
    const s = this.settings;
    const auto = QUALITY_PRESETS[this.recommended()].label;
    const volume = h('input', {
      type: 'range', min: '0', max: '100', step: '5', value: String(Math.round(s.get('volume') * 100)), id: 'setting-volume',
      on: { input: (/** @type {Event} */ e) => s.set('volume', Number(/** @type {HTMLInputElement} */ (e.target).value) / 100) },
    });
    const fps = h('input', { type: 'checkbox', id: 'setting-fps', checked: s.get('showFps'), on: { change: (/** @type {Event} */ e) => s.set('showFps', /** @type {HTMLInputElement} */ (e.target).checked) } });
    this.body.replaceChildren(
      segmented('Graphics', [
        { value: 'auto', text: `Auto (${auto})` }, { value: 'low', text: 'Low' }, { value: 'medium', text: 'Medium' }, { value: 'high', text: 'High' },
      ], s.get('quality'), (v) => s.set('quality', /** @type {any} */ (v))),
      segmented('Camera', [{ value: 'chase', text: 'Chase' }, { value: 'far', text: 'Far' }, { value: 'bumper', text: 'Bumper' }], s.get('camera'), (v) => s.set('camera', /** @type {any} */ (v))),
      segmented('Speed', [{ value: 'kmh', text: 'km/h' }, { value: 'mph', text: 'mph' }], s.get('units'), (v) => s.set('units', /** @type {any} */ (v))),
      h('div', { class: 'setting' }, h('label', { class: 'setting-label', for: 'setting-volume', text: 'Volume' }), volume),
      h('div', { class: 'setting setting-inline' }, h('label', { class: 'setting-label', for: 'setting-fps', text: 'Show frame rate' }), fps),
    );
  }
}

export class WhatsNewPanel extends Panel {
  /** @param {HTMLElement} parent */
  constructor(parent) {
    super(parent, "What's new");
  }

  render() {
    const list = (/** @type {string} */ mark, /** @type {string} */ kind, /** @type {string[]} */ items) =>
      items.length ? h('ul', { class: `changes changes-${kind}` }, ...items.map((t) => h('li', {}, h('span', { class: 'change-mark', text: mark, 'aria-hidden': 'true' }), t))) : null;
    this.body.replaceChildren(...CHANGELOG.map((e) => h('article', { class: 'release' },
      h('header', { class: 'release-head' }, h('span', { class: 'tape', text: `V${e.version}` }), h('h3', { text: e.title }), h('time', { datetime: e.date, text: formatDate(e.date) })),
      list('+', 'added', e.added),
      list('~', 'improved', e.improved),
      list('−', 'fixed', e.fixed),
    )));
  }
}

export class ControlsPanel extends Panel {
  /** @param {HTMLElement} parent @param {boolean} touch list the touch controls first */
  constructor(parent, touch) {
    super(parent, 'Controls');
    this.touch = touch;
  }

  render() {
    const keyboard = h('section', { class: 'controls-section' },
      h('h3', { text: 'Keyboard' }),
      h('dl', { class: 'controls-list' }, ...KEYBOARD_HELP.flatMap(([keys, what]) => [
        h('dt', {}, ...keys.map((k) => (ARROW_KEYS[k]
          ? h('kbd', { class: 'key key-arrow', 'aria-label': `${k} arrow`, html: ARROW_KEYS[k] })
          : h('kbd', { class: 'key', text: k })))),
        h('dd', { text: what }),
      ])),
    );
    const touch = h('section', { class: 'controls-section' },
      h('h3', { text: 'Touch' }),
      h('dl', { class: 'controls-list' }, ...TOUCH_HELP.flatMap(([where, what]) => [
        h('dt', {}, h('span', { class: 'key key-touch', text: where })),
        h('dd', { text: what }),
      ])),
    );
    this.body.replaceChildren(...(this.touch ? [touch, keyboard] : [keyboard, touch]));
  }
}

export class FeedbackPanel extends Panel {
  /** @param {HTMLElement} parent @param {() => FeedbackInfo} info details sent along with the message */
  constructor(parent, info) {
    super(parent, 'Feedback');
    this.info = info;
    /** Kept if the panel is closed half way through writing. */
    this.draft = { kind: 'idea', message: '', contact: '' };
    this.sending = false;
  }

  render() {
    const draft = this.draft;
    const kinds = [['bug', 'Bug'], ['idea', 'Idea'], ['other', 'Other']].map(([value, text]) => h('button', {
      type: 'button', class: 'seg-option', text, 'aria-pressed': String(draft.kind === value),
      on: { click: () => { draft.kind = value; for (const b of kinds) b.setAttribute('aria-pressed', String(b === kinds[['bug', 'idea', 'other'].indexOf(value)])); } },
    }));
    const message = h('textarea', {
      class: 'text-area', id: 'feedback-message', rows: '5', maxlength: '2000', required: true,
      placeholder: 'What happened, or what would make the yard better?',
      on: { input: () => { draft.message = message.value; count.textContent = `${message.value.length} / 2000`; } },
    });
    message.value = draft.message;
    const count = h('span', { class: 'char-count', text: `${draft.message.length} / 2000` });
    const contact = h('input', {
      class: 'text-input', id: 'feedback-contact', type: 'text', maxlength: '120', autocomplete: 'name',
      placeholder: 'So we can reply (optional)',
      on: { input: () => { draft.contact = contact.value; } },
    });
    contact.value = draft.contact;
    // Hidden from people; bots fill it in and get politely ignored.
    const website = h('input', { class: 'hp', type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' });
    const status = h('p', { class: 'form-status', role: 'status', 'aria-live': 'polite' });
    const send = h('button', { class: 'button-primary', type: 'submit' }, 'Send', h('span', { html: ARROW }));

    const form = h('form', {
      class: 'feedback-form', novalidate: true,
      on: {
        submit: async (/** @type {Event} */ e) => {
          e.preventDefault();
          if (this.sending) return;
          if (draft.message.trim().length < 3) {
            status.textContent = 'Write a little more first.';
            status.classList.add('error');
            message.focus();
            return;
          }
          this.sending = true;
          send.disabled = true;
          status.classList.remove('error');
          status.textContent = 'Sending...';
          const result = await this.#send(website.value);
          this.sending = false;
          send.disabled = false;
          if (result.ok) {
            this.draft = { kind: 'idea', message: '', contact: draft.contact };
            this.#thanks();
          } else {
            status.textContent = result.message;
            status.classList.add('error');
          }
        },
      },
    },
      h('p', { class: 'form-intro', text: 'Found a bug or got an idea for the yard? It goes straight to the workshop.' }),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Kind of feedback' }, ...kinds),
      h('div', { class: 'field' }, h('label', { class: 'setting-label', for: 'feedback-message', text: 'Message' }), message, count),
      h('div', { class: 'field' }, h('label', { class: 'setting-label', for: 'feedback-contact', text: 'Name or email' }), contact),
      website,
      h('div', { class: 'form-foot' }, send, status),
    );
    this.body.replaceChildren(form);
  }

  /** @param {string} website the hidden field @returns {Promise<{ ok: boolean, message: string }>} */
  async #send(website) {
    try {
      const response = await fetch(GAME.feedbackEndpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...this.draft, website, info: this.info() }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.ok) return { ok: true, message: '' };
      return { ok: false, message: typeof data.message === 'string' && response.status < 500 ? data.message : 'It did not send. Try again in a minute.' };
    } catch {
      return { ok: false, message: 'It did not send. Check your connection and try again.' };
    }
  }

  #thanks() {
    this.body.replaceChildren(h('div', { class: 'thanks' },
      h('p', { class: 'thanks-title', text: 'Thanks!' }),
      h('p', { text: 'Your message is in the workshop.' }),
      h('div', { class: 'form-foot' },
        h('button', { class: 'button-primary', type: 'button', text: 'Done', on: { click: () => this.close() } }),
        h('button', { class: 'button-quiet', type: 'button', text: 'Send another', on: { click: () => this.render() } }),
      ),
    ));
    /** @type {HTMLButtonElement | null} */ (this.body.querySelector('.button-primary'))?.focus({ preventScroll: true });
  }
}

/** @param {string} iso yyyy-mm-dd */
function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}
