import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FixedStep } from '../site/test/game/core/FixedStep.js';
import { Settings, DEFAULT_SETTINGS, SETTINGS_KEY, migrate } from '../site/test/game/core/Settings.js';
import { quatFromYaw, rotate, yawOf } from '../site/test/game/core/quat.js';
import { buildTerrain } from '../site/test/game/sim/terrain.js';
import { YARD } from '../site/test/game/config/yard.js';
import { CHANGELOG } from '../site/test/game/data/changelog.js';
import { VERSION } from '../site/test/game/version.js';

/** In-memory stand-in for localStorage. */
function memoryStorage() {
  /** @type {Map<string, string>} */
  const m = new Map();
  return { getItem: (/** @type {string} */ k) => m.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => void m.set(k, v) };
}

test('FixedStep runs whole steps and returns the leftover as alpha', () => {
  const loop = new FixedStep(0.01);
  let ticks = 0;
  const alpha = loop.advance(0.035, () => ticks++);
  assert.equal(ticks, 3);
  assert.ok(Math.abs(alpha - 0.5) < 1e-6);
});

test('FixedStep caps a long stall instead of spiralling', () => {
  const loop = new FixedStep(0.01, 5);
  let ticks = 0;
  loop.advance(10, () => ticks++);
  assert.equal(ticks, 5);
});

test('Settings fall back to defaults and persist changes', () => {
  const storage = memoryStorage();
  const s = new Settings(storage);
  assert.deepEqual(s.values, DEFAULT_SETTINGS);
  let changed = '';
  s.on('change', ({ key }) => (changed = key));
  s.set('volume', 0.2);
  assert.equal(changed, 'volume');
  assert.equal(new Settings(storage).get('volume'), 0.2);
});

test('Settings migration drops junk and clamps values', () => {
  const data = migrate({ values: { volume: 9, quality: 'ultra', units: 'mph', bogus: true } });
  assert.equal(data.volume, 1);
  assert.equal(data.quality, 'auto');
  assert.equal(data.units, 'mph');
  assert.ok(!('bogus' in data));
  const storage = memoryStorage();
  storage.setItem(SETTINGS_KEY, '{not json');
  assert.deepEqual(new Settings(storage).values, DEFAULT_SETTINGS);
});

test('quaternion helpers agree on yaw', () => {
  for (const yaw of [0, 0.7, -2.1, Math.PI / 2]) {
    assert.ok(Math.abs(yawOf(quatFromYaw(yaw)) - yaw) < 1e-9);
  }
  const f = rotate(quatFromYaw(-Math.PI / 2), { x: 1, y: 0, z: 0 });
  assert.ok(Math.abs(f.z - 1) < 1e-9, 'yaw -90 degrees points +X to +Z (south)');
});

test('terrain is deterministic and keeps slabs flush', () => {
  const a = buildTerrain(YARD.ground, [{ x0: 0, x1: 2, z0: 0, z1: 2 }]);
  const b = buildTerrain(YARD.ground, [{ x0: 0, x1: 2, z0: 0, z1: 2 }]);
  assert.deepEqual(a.heights, b.heights);
  assert.ok(Math.abs(a.heightAt(1, 1)) < 1e-6, 'flat under the slab');
  assert.equal(a.surfaceAt(-5, -5), 'dirt');
  assert.equal(a.surfaceAt(5, 3), 'grass');
});

test('changelog starts with the current version and uses the house format', () => {
  assert.equal(CHANGELOG[0].version, VERSION);
  for (const entry of CHANGELOG) {
    assert.match(entry.version, /^\d+\.\d+\.\d+$/);
    for (const key of ['added', 'improved', 'fixed']) assert.ok(Array.isArray(entry[key]));
  }
});
