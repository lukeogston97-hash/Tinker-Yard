import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../site/test/game/sim/Simulation.js';
import { YARD } from '../site/test/game/config/yard.js';

await RAPIER.init();

/** @param {Simulation} sim @param {number} seconds */
function run(sim, seconds) {
  const steps = Math.round(seconds / sim.dt);
  for (let i = 0; i < steps; i++) sim.step();
}

test('parked buggies settle on all four wheels', () => {
  const sim = new Simulation(RAPIER, YARD);
  run(sim, 2);
  for (const v of sim.vehicles.values()) {
    assert.ok(v.upright > 0.98, `${v.id} upright ${v.upright}`);
    assert.ok(v.wheels.every((w) => w.contact), `${v.id} wheels on the ground`);
    assert.ok(Math.abs(v.speed) < 0.05, `${v.id} stays parked`);
  }
});

test('a driver accelerates to a sensible top speed and can steer', () => {
  const sim = new Simulation(RAPIER, YARD);
  const car = sim.join('p1');
  run(sim, 0.5);
  const start = car.body.translation();
  sim.setControls('p1', { throttle: 1 });
  run(sim, 1.2);
  assert.ok(car.speed > 6 && car.speed < 11.5, `speed after 1.2 s was ${car.speed.toFixed(2)}`);
  const moved = car.body.translation();
  assert.ok(start.x - moved.x > 3, 'buggies parked facing west drive west');
  sim.setControls('p1', { throttle: 0.4, steer: 1 });
  const yawBefore = car.body.rotation();
  run(sim, 0.6);
  assert.notDeepEqual(car.body.rotation(), yawBefore);
  assert.ok(car.upright > 0.5, 'does not flip on a moderate turn');
});

test('braking stops the car', () => {
  const sim = new Simulation(RAPIER, YARD);
  const car = sim.join('p1');
  sim.setControls('p1', { throttle: 1 });
  run(sim, 1);
  sim.setControls('p1', { throttle: 0, brake: 1 });
  run(sim, 2);
  assert.ok(Math.abs(car.speed) < 0.3, `still moving at ${car.speed.toFixed(2)}`);
});

test('join takes a free buggy and Tab moves to the next free one', () => {
  const sim = new Simulation(RAPIER, YARD);
  const a = sim.join('p1');
  const b = sim.join('p2');
  assert.notEqual(a.id, b.id);
  const next = sim.switchVehicle('p1');
  assert.ok(next && next.id !== a.id && next.id !== b.id, 'skips the buggy p2 is driving');
  assert.equal(a.driverId, null, 'old buggy is parked again');
  assert.equal(sim.vehicleOf('p1'), next);
});

test('a new buggy appears when every buggy is taken', () => {
  const sim = new Simulation(RAPIER, YARD);
  const parked = sim.vehicles.size;
  for (let i = 0; i < parked; i++) sim.join(`p${i}`);
  const extra = sim.join('late');
  assert.equal(sim.vehicles.size, parked + 1);
  assert.equal(extra.driverId, 'late');
});

test('a spare buggy is tidied away once nobody has driven it for a while', () => {
  const sim = new Simulation(RAPIER, YARD, { spareIdleSeconds: 0.5 });
  /** @type {string[]} */
  const removed = [];
  sim.on('vehicleRemoved', (v) => removed.push(v.id));
  const parked = sim.vehicles.size;
  for (let i = 0; i < parked; i++) sim.join(`p${i}`);
  const spare = sim.join('late');
  assert.ok(spare.spare);
  run(sim, 1);
  assert.ok(sim.vehicles.has(spare.id), 'kept while someone drives it');
  sim.leave('late');
  run(sim, 0.6);
  assert.deepEqual(removed, [spare.id]);
  assert.equal(sim.vehicles.size, parked, 'parked buggies are never tidied away');
  run(sim, 0.2); // the world keeps stepping without the removed body
});

test('restored vehicle ids never clash with new ones', () => {
  const a = new Simulation(RAPIER, YARD);
  for (let i = 0; i < a.vehicles.size; i++) a.join(`p${i}`);
  const spare = a.join('late');
  const snap = a.snapshot();
  const b = new Simulation(RAPIER, YARD);
  b.restore(snap);
  assert.ok(b.vehicles.has(spare.id));
  const next = b.addVehicle('buggy', 'blue', [0, 0, 0], 0);
  assert.notEqual(next.id, spare.id);
});

test('reset puts a flipped buggy back on its wheels', () => {
  const sim = new Simulation(RAPIER, YARD);
  const car = sim.join('p1');
  car.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true); // upside down
  run(sim, 2);
  assert.ok(car.needsReset, 'notices it is stuck');
  sim.resetVehicle('p1');
  run(sim, 1);
  assert.ok(car.upright > 0.95);
});

test('snapshots round-trip', () => {
  const a = new Simulation(RAPIER, YARD);
  a.join('p1');
  a.setControls('p1', { throttle: 1, steer: 0.3 });
  run(a, 1);
  const snap = JSON.parse(JSON.stringify(a.snapshot()));
  const b = new Simulation(RAPIER, YARD);
  b.restore(snap);
  const pa = a.vehicles.get(snap.vehicles[0].id)?.body.translation();
  const pb = b.vehicles.get(snap.vehicles[0].id)?.body.translation();
  assert.ok(pa && pb && Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z) < 1e-6);
  assert.equal(b.tick, a.tick);
});

test('loose props settle without sinking, wandering off or rattling', () => {
  const sim = new Simulation(RAPIER, YARD);
  run(sim, 5);
  /** @type {import('../site/test/game/sim/PhysicsWorld.js').Impact[]} */
  const knocks = [];
  sim.on('impact', (k) => knocks.push(k));
  run(sim, 2);
  const { x0, x1, z0, z1 } = YARD.bounds;
  for (const p of sim.props.values()) {
    const t = p.body.translation();
    const ground = sim.terrain.heightAt(t.x, t.z);
    assert.ok(t.y > ground - 0.05, `${p.id} sank into the ground (${t.y.toFixed(2)} below ${ground.toFixed(2)})`);
    assert.ok(t.x > x0 && t.x < x1 && t.z > z0 && t.z < z1, `${p.id} left the yard`);
    const v = p.body.linvel();
    assert.ok(Math.hypot(v.x, v.y, v.z) < 0.1, `${p.id} is still moving`);
  }
  assert.equal(knocks.length, 0, `a settled yard is quiet (${knocks.length} knocks)`);
});

test('a crash is reported as a knock, with where, how hard and what was hit', () => {
  const yard = {
    ...YARD,
    props: [{ type: 'fence', pos: /** @type {[number, number, number]} */ ([3, 0, 0]), yaw: Math.PI / 2, params: { length: 4 } }],
    vehicles: [{ type: 'buggy', livery: 'orange', pos: /** @type {[number, number, number]} */ ([0, 0, 0]), yaw: 0 }],
  };
  const sim = new Simulation(RAPIER, yard);
  /** @type {import('../site/test/game/sim/PhysicsWorld.js').Impact[]} */
  const knocks = [];
  sim.on('impact', (k) => knocks.push(k));
  run(sim, 1);
  assert.equal(knocks.length, 0, 'settling onto the wheels is not a knock');
  const car = sim.join('p1');
  sim.setControls('p1', { throttle: 1 });
  run(sim, 2);
  const hit = knocks.find((k) => k.a === car.id || k.b === car.id);
  assert.ok(hit, 'driving into the fence knocks');
  assert.ok(hit.impulse > 2, `a proper thump (${hit.impulse.toFixed(2)} N s)`);
  assert.ok(Math.abs(hit.x - 3) < 0.4, `at the fence (x ${hit.x.toFixed(2)})`);
  assert.ok([hit.surfaceA, hit.surfaceB].includes('steel'), 'the fence is steel');
  assert.ok(knocks.length < 6, `one crash, not a stream of knocks (${knocks.length})`);
});
