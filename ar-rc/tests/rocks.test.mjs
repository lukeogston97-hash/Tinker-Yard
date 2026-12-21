// The rock garden: the layout itself, and the crawler surviving it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene, RAPIER } from './helpers.mjs';
import { makeRockGarden, mulberry32 } from '../../site/ar/js/world/rockgen.js';
import { createRockBodies, removeRockBodies } from '../../site/ar/js/physics/rocks.js';

const ID = { x: 0, y: 0, z: 0, w: 1 };

test('the same seed always gives the same garden, a new seed a new one', () => {
  assert.deepEqual(makeRockGarden(7), makeRockGarden(7));
  assert.notDeepEqual(makeRockGarden(7), makeRockGarden(8));
});

test('rocks stay inside the marked footprint and leave the car its starting spot', () => {
  for (const seed of [1, 2, 3, 50, 999]) {
    const garden = makeRockGarden(seed);
    assert.equal(garden.length, 25);
    assert.ok(garden.some((r) => r.loose) && garden.some((r) => !r.loose), 'both fixed rocks and loose stones');
    for (const r of garden) {
      assert.ok(Math.abs(r.x) <= 0.47, `seed ${seed}: rock at x ${r.x}`);
      assert.ok(r.z >= 0.28 && r.z <= 1.3, `seed ${seed}: rock at z ${r.z}`);
      assert.ok(r.points.length >= 12 && r.points.length % 3 === 0, 'corner points as x, y, z triples');
      assert.ok([...r.points].every(Number.isFinite));
      assert.ok(r.h > 0.01 && r.h < 0.1, `seed ${seed}: rock height ${r.h}`);
    }
  }
});

test('rock bodies are added to the world and removed again', () => {
  const s = scene();
  const before = s.world.bodies.len();
  const rocks = createRockBodies(RAPIER, s.world, makeRockGarden(4), { x: 1, z: 2 }, 0.5);
  assert.equal(s.world.bodies.len(), before + 25);
  removeRockBodies(s.world, rocks);
  assert.equal(s.world.bodies.len(), before);
});

test('crawling straight over the garden never flips or breaks the car', () => {
  for (const seed of [1, 2, 3]) for (const throttle of [0.3, 0.7]) {
    const s = scene();
    const rocks = createRockBodies(RAPIER, s.world, makeRockGarden(seed));
    s.car.setPose({ x: 0, y: 0, z: 0 }, ID, 0.005); s.run(0.5);
    s.car.input.throttle = throttle;
    let fastest = 0, minUp = 1, looseFastest = 0;
    s.run(8, () => {
      fastest = Math.max(fastest, s.maxSpeed()); minUp = Math.min(minUp, s.upY());
      for (const r of rocks) if (r.rock.loose) { const v = r.body.linvel(); looseFastest = Math.max(looseFastest, Math.hypot(v.x, v.y, v.z)); }
    });
    const tag = `seed ${seed}, throttle ${throttle}`;
    assert.ok(s.finite(), tag);
    assert.ok(minUp > 0.6, `${tag}: tipped to ${minUp}`);
    assert.ok(fastest < 4, `${tag}: a car part reached ${fastest} m/s`);
    assert.ok(looseFastest < 4, `${tag}: a loose stone reached ${looseFastest} m/s`);
    assert.ok(s.pos().z > 0.3, `${tag}: got going (z ${s.pos().z})`);
  }
});

test('20 seconds of random stick-waggling in the rocks stays sane', () => {
  for (const seed of [11, 12]) {
    const s = scene(); const rand = mulberry32(seed);
    createRockBodies(RAPIER, s.world, makeRockGarden(seed));
    s.car.setPose({ x: 0, y: 0, z: 0 }, ID, 0.005); s.run(0.5);
    let fastest = 0, next = 0;
    s.run(20, (t) => {
      if (t >= next) { next = t + 0.3 + rand() * 1.5; s.car.input.throttle = rand() * 2 - 0.6; s.car.input.steer = rand() * 2 - 1; }
      fastest = Math.max(fastest, s.maxSpeed());
    });
    assert.ok(s.finite(), `seed ${seed}`);
    assert.ok(fastest < 5, `seed ${seed}: a car part reached ${fastest} m/s`);
    assert.ok(s.pos().y > -0.05 && s.pos().y < 0.6, `seed ${seed}: car ended at height ${s.pos().y}`);
  }
});
