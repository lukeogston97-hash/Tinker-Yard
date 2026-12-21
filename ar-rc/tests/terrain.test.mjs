// Real objects made solid: the car against things the (pretend) phone has seen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene, RAPIER, STEP, CRAWLER_SPEC } from './helpers.mjs';
import { createHeightMap } from '../../site/ar/js/world/heightmap.js';
import { createTerrain } from '../../site/ar/js/physics/terrain.js';
import { mulberry32 } from '../../site/ar/js/world/rockgen.js';
import { makeScene, scan } from './fakeDepth.mjs';

const ID = { x: 0, y: 0, z: 0, w: 1 };

// A parked car, a map that has looked at `boxes`, and the terrain that makes the map solid.
function setup(boxes, scanOptions = {}) {
  const s = scene();
  s.car.setPose({ x: 0, y: 0, z: 0 }, ID, 0.005); s.run(0.5);
  const map = createHeightMap();
  const look = (b, frames = 30, o = {}) => scan(map, makeScene(b), frames, { rand: mulberry32(3), ...scanOptions, ...o });
  look(boxes);
  const terrain = createTerrain(RAPIER, s.world, map);
  // run the game the way game.js does: terrain follows the car every "frame" (4 physics steps)
  const drive = (seconds, each) => {
    const frames = Math.round(seconds * 60);
    for (let f = 0; f < frames; f++) {
      const p = s.pos(), fw = s.car.forward(); map.follow(p.x, p.z); terrain.update(1 / 60, { x: p.x, z: p.z, yaw: Math.atan2(fw.x, fw.z) });
      for (let k = 0; k < 4; k++) { s.car.preStep(STEP); s.world.step(); }
      if (each) each();
    }
  };
  return { ...s, map, terrain, look, drive };
}

test('with nothing real around, nothing is added to the physics world', () => {
  const t = setup([]);
  const bodies = t.world.bodies.len();
  t.drive(1);
  assert.equal(t.terrain.hasCollider, false);
  assert.equal(t.world.bodies.len(), bodies);
});

test('a real wall stops the car', () => {
  const t = setup([{ min: [-2, 0, 1.0], max: [2, 2.4, 1.2] }], { target: [0, 0, 1.0] });
  t.car.input.throttle = 1;
  let fastest = 0;
  t.drive(4, () => { fastest = Math.max(fastest, t.maxSpeed()); });
  assert.ok(t.terrain.hasCollider);
  assert.ok(t.finite());
  const z = t.pos().z;
  assert.ok(z > 0.5 && z < 0.85, `chassis stopped at z ${z} (wall face at 1.0, bumper 0.26 ahead of the chassis)`);
  assert.ok(fastest < 4, `a part reached ${fastest} m/s`);
  // without the wall it would be far past it
  const free = setup([]); free.car.input.throttle = 1; free.drive(4);
  assert.ok(free.pos().z > 3);
});

test('it climbs over a real 5 cm plank lying across its path', () => {
  const t = setup([{ min: [-0.6, 0, 0.8], max: [0.6, 0.05, 0.95] }], { target: [0, 0, 0.9], eye: [0, 0.9, 0.1] }); // a small thing, so a close look
  assert.ok(Math.abs(t.map.heightAt(0, 0.87) - 0.05) < 0.012, `plank maps as ${t.map.heightAt(0, 0.87)} m`);
  t.car.input.throttle = 0.5;
  let highest = 0, minUp = 1;
  t.drive(6, () => { highest = Math.max(highest, t.pos().y); minUp = Math.min(minUp, t.upY()); });
  assert.ok(highest > CRAWLER_SPEC.wheelRadius + 0.015, `chassis only rose to ${highest}`);
  assert.ok(t.pos().z > 1.4, `ended at z ${t.pos().z}`);
  assert.ok(minUp > 0.9 && t.finite());
});

test('the ground under the car does not jump when something is detected there', () => {
  const t = setup([]);
  t.drive(0.5);
  // a box "appears" right where the car is standing (the phone was wrong, or someone put it there)
  t.look([{ min: [-0.3, 0, -0.3], max: [0.3, 0.1, 0.3] }], 30);
  assert.ok(t.map.heightAt(0, 0) > 0.08, 'the map has it');
  let fastest = 0;
  t.drive(2, () => { fastest = Math.max(fastest, t.maxSpeed()); });
  assert.ok(Math.abs(t.pos().y - CRAWLER_SPEC.wheelRadius) < 0.004, `car height ${t.pos().y}`);
  assert.ok(fastest < 0.05, `car was shoved at ${fastest} m/s`);
  // once the car is picked up and put down beside it, the box is solid
  t.car.setPose({ x: 0.8, y: 0, z: 0 }, ID, 0.03); t.terrain.recentre(0.8, 0);
  t.drive(0.5);
  const hit = t.world.castRay(new RAPIER.Ray({ x: 0.15, y: 1, z: 0 }, { x: 0, y: -1, z: 0 }), 2, true);
  assert.ok(hit && Math.abs(1 - hit.timeOfImpact - 0.1) < 0.02, `box top found at ${hit ? 1 - hit.timeOfImpact : 'nothing'}`);
  assert.ok(Math.abs(t.pos().y - CRAWLER_SPEC.wheelRadius) < 0.004, 'car sits on the floor beside it');
});

test('the car can be set down on top of a real box', () => {
  const t = setup([{ min: [0.6, 0, 0.6], max: [1.4, 0.15, 1.4] }], { target: [1.0, 0, 1.0], eye: [0.4, 1.4, -0.4] });
  const top = t.terrain.tallestUnder(1.0, 1.0, 0);
  assert.ok(Math.abs(top - 0.15) < 0.015, `box top reads ${top}`);
  assert.equal(t.terrain.tallestUnder(0.2, 1.0, 0), 0, 'a clear spot beside the box reads as clear');
  t.car.setPose({ x: 1.0, y: 0, z: 1.0 }, ID, top + 0.03); t.terrain.recentre(1.0, 1.0);
  t.drive(1.5);
  assert.ok(Math.abs(t.pos().y - (0.15 + CRAWLER_SPEC.wheelRadius)) < 0.012, `car resting at ${t.pos().y}`);
  assert.ok(t.upY() > 0.995 && t.finite());
});

test('the patch follows the car, and a far wall is still solid when it gets there', () => {
  const t = setup([{ min: [-2, 0, 2.4], max: [2, 2.4, 2.6] }], { target: [0, 0, 2.2], eye: [0, 1.4, 0.2] });
  t.car.input.throttle = 1;
  t.drive(6);
  const z = t.pos().z;
  assert.ok(z > 1.9 && z < 2.25, `chassis stopped at z ${z} (wall face at 2.4)`);
  assert.ok(t.terrain.stats.builds >= 2, 'patch was rebuilt as the car moved');
});

test('a wall first seen when the car is already nose-up to it still stops the car', () => {
  const t = setup([]);
  t.drive(0.3);
  t.look([{ min: [-2, 0, 0.28], max: [2, 2.4, 0.5] }], 30); // bumper is 0.26 ahead of the chassis: 2 cm to spare
  t.car.input.throttle = 1;
  let fastest = 0;
  t.drive(4, () => { fastest = Math.max(fastest, t.maxSpeed()); });
  assert.ok(t.pos().z < 0.12, `car got to z ${t.pos().z} through a wall at 0.3`);
  assert.ok(t.finite() && fastest < 4, `a part reached ${fastest} m/s`);
});

test('a wall found to be cutting through the bumper nudges the car back out, gently, and then holds it', () => {
  const t = setup([]);
  t.drive(0.3);
  t.look([{ min: [-2, 0, 0.24], max: [2, 2.4, 0.5] }], 30); // the bumper reaches 0.26: it is 2 cm inside this wall
  let fastest = 0, minUp = 1;
  t.drive(1.5, () => { fastest = Math.max(fastest, t.maxSpeed()); minUp = Math.min(minUp, t.upY()); });
  const z = t.pos().z;
  assert.ok(z < 0.005 && z > -0.12, `car ended at z ${z}`);
  assert.ok(fastest < 1.0, `car was thrown at ${fastest} m/s`);
  assert.ok(minUp > 0.97 && Math.abs(t.pos().y - CRAWLER_SPEC.wheelRadius) < 0.006, `tipped to ${minUp}, height ${t.pos().y}`);
  // lean on it hard: a crawler rears up against a wall, but no wheel may end up beyond it
  t.car.input.throttle = 1;
  let furthest = -1;
  t.drive(4, () => { for (const w of t.car.wheels) furthest = Math.max(furthest, w.translation().z); });
  assert.ok(furthest < 0.24, `a wheel got to z ${furthest}, past the wall face at 0.24`);
  assert.ok(t.finite());
});

test('the car cannot climb over a wall, however sticky the tyres', () => {
  const t = setup([{ min: [-2, 0, 1.0], max: [2, 2.4, 1.2] }], { target: [0, 0, 1.0] });
  t.car.setTyreGrip(2.2);
  t.car.input.throttle = 1;
  let furthest = -1, fastest = 0;
  t.drive(8, () => { for (const w of t.car.wheels) furthest = Math.max(furthest, w.translation().z); fastest = Math.max(fastest, t.maxSpeed()); });
  assert.ok(furthest < 1.0, `a wheel got to z ${furthest}, past the wall face at 1.0`);
  assert.ok(t.finite() && fastest < 6, `a part reached ${fastest} m/s`);
});

// Knock out two columns of map points in every three, as if the phone had only glimpsed things.
function thinOut(map) {
  const { n, committed, solid } = map;
  let left = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const idx = i + j * n; if (solid[idx] && i % 3 !== 0) { solid[idx] = 0; committed[idx] = 0; } else if (solid[idx]) left++; }
  return left;
}

test('a box top seen only as scattered points still carries the car', () => {
  const t = setup([{ min: [0.6, 0, 0.6], max: [1.4, 0.15, 1.4] }], { target: [1.0, 0, 1.0], eye: [0.4, 1.4, -0.4] });
  assert.ok(thinOut(t.map) > 30);
  t.car.setPose({ x: 1.0, y: 0, z: 1.0 }, ID, 0.15 + 0.03); t.terrain.recentre(1.0, 1.0);
  t.drive(1.5);
  assert.ok(Math.abs(t.pos().y - (0.15 + CRAWLER_SPEC.wheelRadius)) < 0.015, `car resting at ${t.pos().y}`);
  assert.ok(t.upY() > 0.99, `tilted to ${t.upY()}`);
});

test('a wall seen only as scattered points still stops the car', () => {
  const t = setup([{ min: [-2, 0, 1.0], max: [2, 2.4, 1.2] }], { target: [0, 0, 1.0] });
  assert.ok(thinOut(t.map) > 15);
  t.terrain.recentre(0, 0);
  t.car.input.throttle = 1; t.drive(4);
  assert.ok(t.pos().z < 0.85, `car got to z ${t.pos().z} through a wall at 1.0`);
});

test('rebuilding the patch under a loaded car moves it by less than a millimetre or two, and is quick', () => {
  const wall = { min: [-2, 0, 0.5], max: [2, 2.4, 0.7] };
  const t = setup([wall], { target: [0, 0, 0.6] });
  t.car.input.throttle = 1; t.drive(2); // hard up against the wall, and keep pushing
  const car = () => { const p = t.pos(), f = t.car.forward(); return { x: p.x, z: p.z, yaw: Math.atan2(f.x, f.z) }; };
  let worstJump = 0, slowest = 0;
  for (let k = 0; k < 8; k++) {
    const p0 = t.pos();
    t.terrain.rebuild(car()); slowest = Math.max(slowest, t.terrain.stats.buildMs);
    for (let q = 0; q < 24; q++) { t.car.preStep(STEP); t.world.step(); const p = t.pos(); worstJump = Math.max(worstJump, Math.hypot(p.x - p0.x, p.y - p0.y, p.z - p0.z)); }
    t.drive(0.4);
  }
  assert.ok(worstJump < 0.002, `chassis jumped ${(worstJump * 1000).toFixed(2)} mm`);
  assert.ok(slowest < 8, `a rebuild took ${slowest.toFixed(1)} ms`);
  assert.ok(Math.abs(t.map.heightAt(0, 0.51) - t.map.top) < 0.02, 'the wall is still its full height');
});

test('changes far from the car do not rebuild the patch', () => {
  const t = setup([{ min: [-0.3, 0, 0.6], max: [0.3, 0.1, 0.8] }], { target: [0, 0, 0.6] });
  t.drive(0.5);
  const builds = t.terrain.stats.builds;
  // something turns up 2.5 m away
  t.look([{ min: [-0.3, 0, 0.6], max: [0.3, 0.1, 0.8] }, { min: [2.3, 0, 2.3], max: [2.6, 0.2, 2.6] }], 20, { target: [2.4, 0, 2.4], eye: [1.2, 1.3, 0.8] });
  assert.ok(t.map.heightAt(2.45, 2.45) > 0.1, 'the map has the far thing');
  t.drive(1);
  assert.equal(t.terrain.stats.builds, builds);
});

test('there is no room for the car where a wall stands, but there is on a box and on clear floor', () => {
  const t = setup([{ min: [-2, 0, 1.0], max: [2, 2.4, 1.2] }, { min: [0.6, 0, -0.2], max: [1.2, 0.12, 0.4] }], { target: [0.4, 0, 0.7], eye: [0.2, 1.5, -1.2] });
  assert.equal(t.terrain.blockedAt(0, 0.9, 0), true, 'nose in the wall');
  assert.equal(t.terrain.blockedAt(0, 0.5, 0), false, 'clear floor');
  assert.equal(t.terrain.blockedAt(0.9, 0.1, 0), false, 'on the box');
  assert.ok(Math.abs(t.terrain.tallestUnder(0.9, 0.1, 0) - 0.12) < 0.015);
});

test('there is no edge: a wall eight metres from the start still stops the car', () => {
  const t = setup([]);
  const wall = makeScene([{ min: [-2, 0, 8.0], max: [2, 2.4, 8.2] }]);
  const rand = mulberry32(8);
  t.car.input.throttle = 1;
  let furthest = 0, moves = 0;
  for (let step = 0; step < 24; step++) { // someone walking a little behind the car, filming ahead of it
    const z = t.pos().z;
    scan(t.map, wall, 4, { rand, eye: [0, 1.3, z - 1.2], target: [0, 0, z + 1.0] });
    t.drive(0.5, () => { for (const w of t.car.wheels) furthest = Math.max(furthest, w.translation().z); });
    moves = t.map.state.moves;
  }
  assert.ok(moves >= 5, `the map only moved ${moves} times`);
  assert.ok(t.pos().z > 7.0, `car only got to ${t.pos().z}`);
  assert.ok(furthest < 8.0, `a wheel got to z ${furthest}, past the wall face at 8.0`);
  assert.ok(t.finite());
});
