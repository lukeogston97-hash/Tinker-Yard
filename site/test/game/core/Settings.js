import { Emitter } from './Emitter.js';

/**
 * @typedef {'auto' | 'low' | 'medium' | 'high'} QualitySetting
 * @typedef {'kmh' | 'mph'} SpeedUnits
 * @typedef {{
 *   quality: QualitySetting,
 *   volume: number,
 *   showFps: boolean,
 *   units: SpeedUnits,
 *   camera: 'chase' | 'far' | 'bumper',
 * }} SettingsData
 */

/** Bump when the stored shape changes, and add a step to migrate(). */
export const SETTINGS_SCHEMA = 1;
export const SETTINGS_KEY = 'tinkeryard.settings';

/** @type {SettingsData} */
export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'auto',
  volume: 0.7,
  showFps: false,
  units: 'kmh',
  camera: 'chase',
});

/**
 * Storage that works even when localStorage is blocked (private mode,
 * sandboxed frames, tests): falls back to memory for the session.
 * @returns {Pick<Storage, 'getItem' | 'setItem'>}
 */
export function safeStorage() {
  try {
    const probe = '__tinkeryard_probe__';
    globalThis.localStorage.setItem(probe, '1');
    globalThis.localStorage.removeItem(probe);
    return globalThis.localStorage;
  } catch {
    /** @type {Map<string, string>} */
    const mem = new Map();
    return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, String(v)) };
  }
}

/**
 * Upgrades stored settings from older schemas. Unknown keys are dropped.
 * @param {any} stored
 * @returns {SettingsData}
 */
export function migrate(stored) {
  const data = { ...DEFAULT_SETTINGS };
  if (!stored || typeof stored !== 'object') return data;
  const values = stored.values ?? {};
  for (const key of /** @type {(keyof SettingsData)[]} */ (Object.keys(DEFAULT_SETTINGS))) {
    if (key in values && typeof values[key] === typeof DEFAULT_SETTINGS[key]) /** @type {any} */ (data)[key] = values[key];
  }
  data.volume = Math.min(1, Math.max(0, data.volume));
  if (!['auto', 'low', 'medium', 'high'].includes(data.quality)) data.quality = 'auto';
  if (!['kmh', 'mph'].includes(data.units)) data.units = 'kmh';
  if (!['chase', 'far', 'bumper'].includes(data.camera)) data.camera = 'chase';
  return data;
}

/**
 * Player settings, saved on this device. Emits 'change' with the key that changed.
 * @extends {Emitter<{ change: { key: keyof SettingsData, value: any } }>}
 */
export class Settings extends Emitter {
  /** @param {Pick<Storage, 'getItem' | 'setItem'>} [storage] */
  constructor(storage = safeStorage()) {
    super();
    this.storage = storage;
    /** @type {SettingsData} */
    this.values = this.#load();
  }

  /** @template {keyof SettingsData} K @param {K} key @returns {SettingsData[K]} */
  get(key) {
    return this.values[key];
  }

  /** @template {keyof SettingsData} K @param {K} key @param {SettingsData[K]} value */
  set(key, value) {
    if (this.values[key] === value) return;
    this.values = migrate({ values: { ...this.values, [key]: value } });
    this.#save();
    this.emit('change', { key, value: this.values[key] });
  }

  #load() {
    try {
      const raw = this.storage.getItem(SETTINGS_KEY);
      return migrate(raw ? JSON.parse(raw) : null);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  #save() {
    try {
      this.storage.setItem(SETTINGS_KEY, JSON.stringify({ schema: SETTINGS_SCHEMA, values: this.values }));
    } catch {
      // storage full or blocked: settings still apply for this session
    }
  }
}
