// The three menu panels. Each owns its content; Panel provides the frame.
import { Panel } from './Panel.js';
import { h, ARROW } from './dom.js';
import { QUALITY_PRESETS } from '../config/quality.js';
import { CHANGELOG } from '../data/changelog.js';

/** @typedef {import('../core/Settings.js').Settings} Settings */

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

export class FeedbackPanel extends Panel {
  /** @param {HTMLElement} parent @param {string} url */
  constructor(parent, url) {
    super(parent, 'Feedback');
    this.url = url;
  }

  render() {
    this.body.replaceChildren(
      h('p', { text: 'Found a bug or got an idea for the yard? In-game feedback is coming with the online yard.' }),
      h('p', { text: 'Until then, leave a comment on the Tinkeryard page on itch.io.' }),
      h('a', { class: 'button-primary', href: this.url, target: '_blank', rel: 'noopener' }, 'Open itch.io', h('span', { html: ARROW })),
    );
  }
}

/** @param {string} iso yyyy-mm-dd */
function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}
