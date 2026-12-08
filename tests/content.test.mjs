import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { YARD } from '../site/test/game/config/yard.js';
import { PROP_TYPES } from '../site/test/game/config/props/index.js';
import { VEHICLE_TYPES, LIVERIES } from '../site/test/game/config/vehicles.js';
import { QUALITY_PRESETS } from '../site/test/game/config/quality.js';
import { GAME } from '../site/test/game/config/game.js';
import { Simulation } from '../site/test/game/sim/Simulation.js';
import { LocalSession } from '../site/test/game/session/LocalSession.js';
import { playerId, hasUnseenNews, markNewsSeen } from '../site/test/game/core/identity.js';
import { mixPresets } from '../site/test/game/render/Environment.js';
import { hasLook } from '../site/test/game/render/props/index.js';
import { SURFACES } from '../site/test/game/config/surfaces.js';

await RAPIER.init();

/** @param {number} x @param {number} z */
const inBounds = (x, z) => x > YARD.bounds.x0 && x < YARD.bounds.x1 && z > YARD.bounds.z0 && z < YARD.bounds.z1;

test('every placed prop and parked vehicle refers to something that exists', () => {
  for (const p of YARD.props) assert.ok(PROP_TYPES[p.type], `unknown prop type ${p.type}`);
  for (const v of YARD.vehicles) {
    assert.ok(VEHICLE_TYPES[v.type], `unknown vehicle type ${v.type}`);
    assert.ok(LIVERIES[v.livery], `unknown livery ${v.livery}`);
  }
});

test('every prop type has a look, a known surface and sensible physics', () => {
  for (const [key, type] of Object.entries(PROP_TYPES)) {
    assert.ok(hasLook(key), `${key} has no builder in render/props/`);
    if (type.surface) assert.ok(SURFACES[type.surface], `${key} is made of unknown surface ${type.surface}`);
    for (const shape of type.shapes({})) {
      if (shape.surface) assert.ok(SURFACES[shape.surface], `${key} has a part made of unknown surface ${shape.surface}`);
    }
    if (type.dynamic) assert.ok(type.mass && type.mass > 0 && type.mass < 50, `${key} needs a real mass in kg`);
  }
});

test('every surface has grip, a sound and believable dust', () => {
  for (const [key, s] of Object.entries(SURFACES)) {
    assert.ok(s.grip > 0 && s.side > 0, `${key} grip`);
    assert.ok(['soft', 'wood', 'metal', 'plastic', 'rubber', 'hard'].includes(s.sound), `${key} sound`);
    if (s.dust) assert.ok(s.dust.amount > 0 && s.dust.amount <= 1, `${key} dust amount`);
  }
});

test('parked buggies and spawn points are inside the fences and not on top of each other', () => {
  const spots = [...YARD.vehicles.map((v) => v.pos), ...YARD.spawnPoints.map((s) => s.pos)];
  for (const [x, , z] of spots) assert.ok(inBounds(x, z), `outside the yard at ${x}, ${z}`);
  for (let i = 0; i < spots.length; i++) {
    for (let j = i + 1; j < spots.length; j++) {
      const d = Math.hypot(spots[i][0] - spots[j][0], spots[i][2] - spots[j][2]);
      assert.ok(d >= 0.6, `spots ${i} and ${j} are only ${d.toFixed(2)} m apart`);
    }
  }
});

test('both lighting presets set the same things', () => {
  assert.deepEqual(Object.keys(YARD.lighting.menu).sort(), Object.keys(YARD.lighting.play).sort());
});

test('lighting blends take the short way round the sky', () => {
  const a = { ...YARD.lighting.menu, sunAzimuth: -3 };
  const b = { ...YARD.lighting.menu, sunAzimuth: 3 };
  const mid = mixPresets(a, b, 0.5).sunAzimuth;
  assert.ok(Math.abs(Math.cos(mid) + 1) < 0.01, `sun swung through the east (azimuth ${mid.toFixed(2)})`);
});

test('menu sun glint areas are proper boxes', () => {
  for (const g of YARD.menuShot.glints) {
    for (let k = 0; k < 3; k++) assert.ok(g.min[k] <= g.max[k]);
    assert.ok(g.count > 0);
  }
});

test('quality presets and game settings are complete', () => {
  const keys = Object.keys(QUALITY_PRESETS.high).sort();
  for (const preset of Object.values(QUALITY_PRESETS)) assert.deepEqual(Object.keys(preset).sort(), keys);
  assert.ok(GAME.cameras.length > 0 && GAME.cameras.every((c) => ['chase', 'far', 'bumper'].includes(c)));
});

test('a local session joins, switches and keeps time', async () => {
  const session = new LocalSession(new Simulation(RAPIER, YARD), 'me');
  await session.start();
  const first = session.join();
  assert.equal(session.vehicle(), first);
  const next = session.switchVehicle();
  assert.ok(next && next !== first);
  session.setControls({ throttle: 1, steer: 0, brake: 0 });
  const tick = session.world.tick;
  const alpha = session.update(0.1);
  assert.ok(alpha >= 0 && alpha < 1);
  assert.equal(session.world.tick - tick, 12, '0.1 s is 12 steps at 120 Hz');
  session.leave();
  assert.equal(session.vehicle(), undefined);
});

test('a device keeps its player id and remembers What\'s new', () => {
  /** @type {Map<string, string>} */
  const mem = new Map();
  const storage = { getItem: (/** @type {string} */ k) => mem.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => void mem.set(k, v) };
  const id = playerId(storage);
  assert.match(id, /^[\w-]{8,64}$/);
  assert.equal(playerId(storage), id);
  assert.ok(hasUnseenNews('0.0.1', storage));
  markNewsSeen('0.0.1', storage);
  assert.ok(!hasUnseenNews('0.0.1', storage));
  assert.ok(hasUnseenNews('0.0.2', storage));
});
