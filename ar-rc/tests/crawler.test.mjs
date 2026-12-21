// The crawler's driving behaviour, checked in Node with the same physics code the browser runs.
// Run with: npm test (from the ar-rc folder).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene, CRAWLER_SPEC, CRAWLER_TUNE } from './helpers.mjs';
import { qAxisAngle, qRot, qYaw } from '../../site/ar/js/util/vec.js';

const ID = { x: 0, y: 0, z: 0, w: 1 };
const DEG = 180 / Math.PI;
const rollDeg = (b) => Math.asin(qRot(b.rotation(), { x: 1, y: 0, z: 0 }).y) * DEG;

// A car sitting still on the floor, already settled on its springs.
function parked(tune) {
  const s = scene(tune);
  s.car.setPose({ x: 0, y: 0, z: 0 }, ID, 0.005);
  s.run(0.5);
  return s;
}

// Drive at a full-width ledge of height h. True if the rear wheels end up on top of it.
function climbsLedge(h, throttle, tune) {
  const s = parked(tune);
  s.box([0.5, h / 2, 0.4], [0, h / 2, 0.9]);
  s.car.input.throttle = throttle;
  let up = false;
  s.run(7, () => {
    const rearY = Math.min(s.car.wheels[2].translation().y, s.car.wheels[3].translation().y);
    if (rearY > h + 0.05 && s.car.wheels[2].translation().z > 0.52) up = true;
  });
  assert.ok(s.finite(), 'physics stayed finite');
  return up;
}

test('sits level at ride height and stays still', () => {
  const s = scene();
  s.car.setPose({ x: 0, y: 0, z: 0 }, ID, 0.02);
  s.run(1.5);
  const p = s.pos();
  assert.ok(Math.abs(p.y - CRAWLER_SPEC.wheelRadius) < 0.003, `chassis height ${p.y}`);
  assert.ok(s.upY() > 0.999, 'level');
  assert.ok(s.maxSpeed() < 0.005, `still moving at ${s.maxSpeed()} m/s`);
  for (const k of s.car.shocks) assert.ok(Math.abs(k.len - k.rideLen) < 0.001, `shock at ${k.len}, ride length ${k.rideLen}`);
  for (const w of s.car.wheels) assert.ok(Math.abs(w.translation().y - CRAWLER_SPEC.wheelRadius) < 0.002, 'wheel on the floor');
});

test('drives straight at top speed, then stops when the stick is released', () => {
  const s = parked();
  s.car.input.throttle = 1;
  s.run(2);
  const p = s.pos();
  assert.ok(p.z > 1.5, `went ${p.z} m forward`);
  assert.ok(Math.abs(p.x) < 0.02, `wandered ${p.x} m sideways`);
  assert.ok(Math.abs(s.car.speed() - CRAWLER_TUNE.maxSpeed) < 0.08, `speed ${s.car.speed()}`);
  s.car.input.throttle = 0;
  s.run(1);
  assert.ok(Math.abs(s.car.speed()) < 0.01, `still rolling at ${s.car.speed()}`);
});

test('reverses, slower than it goes forward', () => {
  const s = parked();
  s.car.input.throttle = -1;
  s.run(2);
  assert.ok(s.pos().z < -0.8, `went ${s.pos().z} m`);
  assert.ok(Math.abs(Math.abs(s.car.speed()) - CRAWLER_TUNE.reverseSpeed) < 0.08, `speed ${s.car.speed()}`);
});

test('stick right turns the car to its right, stick left to its left', () => {
  // Forward is +Z and the car's left is +X, so its right is -X.
  for (const steer of [1, -1]) {
    const s = parked();
    s.car.input.throttle = 0.5; s.car.input.steer = steer;
    const xs = [], zs = [];
    s.run(6, () => { const c = s.pos(); xs.push(c.x); zs.push(c.z); });
    const side = steer > 0 ? Math.min(...xs) : Math.max(...xs);
    assert.ok(Math.sign(side) === -steer && Math.abs(side) > 0.5, `steer ${steer} ended up at x ${side}`);
    const diameter = (Math.max(...xs) - Math.min(...xs) + Math.max(...zs) - Math.min(...zs)) / 2;
    assert.ok(diameter > 0.6 && diameter < 1.2, `turning circle ${diameter} m`);
    assert.ok(s.upY() > 0.98, 'stayed flat while turning');
  }
});

test('setPose puts the car where it is asked, facing the right way', () => {
  const s = scene();
  s.car.setPose({ x: 0.5, y: 0, z: -0.3 }, qYaw(1.2), 0.02);
  s.run(1);
  const p = s.pos(), f = s.car.forward();
  assert.ok(Math.hypot(p.x - 0.5, p.z + 0.3) < 0.01, `landed at ${p.x}, ${p.z}`);
  assert.ok(Math.abs(Math.atan2(f.x, f.z) - 1.2) < 0.02, `facing ${Math.atan2(f.x, f.z)}`);
  assert.ok(s.upY() > 0.999);
});

test('crawls over ledges up to just above hub height', () => {
  assert.ok(climbsLedge(0.035, 0.35), '35 mm');
  assert.ok(climbsLedge(0.05, 0.35), '50 mm');
  assert.ok(climbsLedge(0.065, 0.35), '65 mm');
});

test('a tall ledge needs a run-up, or stickier tyres', () => {
  assert.equal(climbsLedge(0.1, 0.35), false, '100 mm at crawl speed should stop it');
  assert.ok(climbsLedge(0.1, 1), '100 mm with a run-up');
  assert.ok(climbsLedge(0.1, 0.35, { tyreGrip: 1.7 }), '100 mm at crawl speed with grip 1.7');
});

test('the axle twists to keep wheels down over a one-sided bump', () => {
  const s = parked();
  s.box([0.12, 0.03, 0.12], [0.112, 0.03, 0.5]);
  s.car.input.throttle = 0.3;
  let twist = 0, minUp = 1;
  s.run(6, () => {
    twist = Math.max(twist, Math.abs(rollDeg(s.car.bodies.axleF) - rollDeg(s.car.bodies.chassis)));
    minUp = Math.min(minUp, s.upY());
  });
  assert.ok(twist > 6, `front axle twisted ${twist} degrees`);
  assert.ok(minUp > 0.9, 'did not tip over');
  assert.ok(s.pos().z > 1.2, `got past the block (z ${s.pos().z})`);
  assert.ok(s.upY() > 0.99, 'back level afterwards');
});

test('climbs a 30 degree ramp and holds on it without the stick', () => {
  const s = parked();
  const th = 30 / DEG, L = 1.6, z0 = 0.4;
  const mid = [0, Math.sin(th) * L / 2, z0 + Math.cos(th) * L / 2], n = [0, Math.cos(th), -Math.sin(th)];
  s.box([0.5, 0.02, L / 2], [mid[0] - n[0] * 0.02, mid[1] - n[1] * 0.02, mid[2] - n[2] * 0.02], qAxisAngle({ x: 1, y: 0, z: 0 }, -th));
  s.car.input.throttle = 0.5;
  s.run(2.2);
  assert.ok(s.pos().y > 0.25, `climbed to ${s.pos().y} m`);
  s.car.input.throttle = 0;
  s.run(0.5);
  const a = s.pos();
  s.run(2);
  const b = s.pos();
  assert.ok(Math.hypot(b.z - a.z, b.y - a.y) < 0.01, `crept ${Math.hypot(b.z - a.z, b.y - a.y) * 1000} mm in 2 s`);
});

test('lands a 25 cm drop on its wheels', () => {
  const s = scene();
  s.car.setPose({ x: 0, y: 0, z: 0 }, ID, 0.25);
  let shortest = 1, longest = 0;
  s.run(2, () => { for (const k of s.car.shocks) { shortest = Math.min(shortest, k.len); longest = Math.max(longest, k.len); } });
  const ride = s.car.shocks[0].rideLen;
  assert.ok(s.finite());
  assert.ok(s.upY() > 0.99, 'upright');
  assert.ok(s.maxSpeed() < 0.01, 'settled');
  assert.ok(ride - shortest < CRAWLER_SPEC.shock.bump + 0.008, `shocks bottomed out too far (${(ride - shortest) * 1000} mm)`);
  assert.ok(longest - ride < CRAWLER_SPEC.shock.droop + 0.008, `shocks topped out too far (${(longest - ride) * 1000} mm)`);
});

test('lying on its roof it stays put and reads as upside down', () => {
  const s = scene();
  s.car.setPose({ x: 0, y: 0.3, z: 0 }, qAxisAngle({ x: 0, y: 0, z: 1 }, Math.PI), 0);
  s.run(3);
  assert.ok(s.finite());
  assert.ok(s.car.up().y < 0.15, `up.y ${s.car.up().y}`);
  assert.ok(s.maxSpeed() < 0.02, 'settled');
  // and it can be set back on its wheels
  s.car.setPose({ x: 0, y: 0, z: 0 }, ID, 0.04);
  s.run(1);
  assert.ok(s.upY() > 0.999 && s.maxSpeed() < 0.01);
});
