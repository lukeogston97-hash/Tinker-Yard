// The game world: physics, the crawler, the rock garden, and keeping what you see in step with them.
// Everything here lives in "game space": the floor is the plane y = 0.
import * as THREE from 'three';
import { createPhysicsWorld, STEP } from './physics/world.js';
import { createCrawlerRig } from './physics/crawlerRig.js';
import { createRockBodies, removeRockBodies } from './physics/rocks.js';
import { createTerrain } from './physics/terrain.js';
import { CRAWLER_SPEC, CRAWLER_TUNE } from './vehicles/crawlerSpec.js';
import { createCrawlerModel } from './vehicles/crawlerModel.js';
import { makeRockGarden } from './world/rockgen.js';
import { createRockMesh, createFixedRocksMesh } from './world/rockMesh.js';
import { qYaw } from './util/vec.js';

const MAX_STEPS_PER_FRAME = 10; // if a frame takes too long the game slows down rather than spiralling

// realMap (world/heightmap.js) is optional: when given, whatever it holds becomes solid around the car.
export function createGame(RAPIER, stage, { realMap = null } = {}) {
  const phys = createPhysicsWorld(RAPIER);
  const terrain = realMap ? createTerrain(RAPIER, phys.world, realMap) : null;
  const tune = { ...CRAWLER_TUNE };
  const rig = createCrawlerRig(RAPIER, phys.world, CRAWLER_SPEC, tune);
  const model = createCrawlerModel(CRAWLER_SPEC);
  model.root.visible = false;
  stage.worldRoot.add(model.root);

  const rockGroup = new THREE.Group();
  stage.worldRoot.add(rockGroup);
  let rocks = []; // { rock, body, mesh }
  let acc = 0;
  let placed = false;
  const home = { x: 0, z: 0, yaw: 0 };
  const stats = { stepMs: 0, steps: 0 };
  const carPos = new THREE.Vector3();

  // Park the car out of the way until it is placed, so it cannot fall forever.
  rig.setPose({ x: 0, y: 0, z: 0 }, qYaw(0), 0.01);

  function placeCar(x, z, yaw, { drop = 0.03 } = {}) {
    const onTopOf = terrain ? Math.min(terrain.tallestUnder(x, z, yaw), realMap.top) : 0; // a real thing here? set the car down on it, not inside it
    rig.setPose({ x, y: 0, z }, qYaw(yaw), drop + onTopOf);
    realMap?.follow(x, z); terrain?.recentre(x, z);
    rig.input.throttle = 0; rig.input.steer = 0;
    home.x = x; home.z = z; home.yaw = yaw;
    placed = true;
    model.root.visible = true;
    model.sync(rig);
  }

  // Take the car off the floor (used while AR is looking for a new floor).
  function unplace() { placed = false; model.root.visible = false; rig.input.throttle = 0; rig.input.steer = 0; terrain?.drop(); }

  // Is there room to set the car down here? Not where a wall or other tall real thing is in the way.
  const roomFor = (x, z, yaw) => !terrain || !terrain.blockedAt(x, z, yaw);

  // Stand the car back on its wheels where it is, facing the way it was.
  function flipUpright() {
    const t = rig.bodies.chassis.translation(), f = rig.forward(), u = rig.up();
    // standing on its nose or tail, "forward" points at the sky: use the roof direction instead
    const yaw = Math.abs(f.y) < 0.8 ? Math.atan2(f.x, f.z) : f.y > 0 ? Math.atan2(-u.x, -u.z) : Math.atan2(u.x, u.z);
    // reared up against a wall there is no room where it lies: back away until there is
    let x = t.x, z = t.z;
    for (let k = 0; k < 14 && !roomFor(x, z, yaw); k++) { x -= Math.sin(yaw) * 0.05; z -= Math.cos(yaw) * 0.05; }
    placeCar(x, z, yaw, { drop: 0.04 });
  }

  function clearRocks() {
    removeRockBodies(phys.world, rocks);
    for (const m of [...rockGroup.children]) { m.geometry.dispose(); rockGroup.remove(m); }
    rocks = [];
  }

  // Lay a fresh rock garden in front of the point (x, z), facing `yaw`. seed = null just clears.
  function setRocks(seed, x, z, yaw) {
    clearRocks();
    if (seed == null) return;
    rocks = createRockBodies(RAPIER, phys.world, makeRockGarden(seed), { x, z }, yaw);
    const fixed = [];
    for (const r of rocks) {
      if (r.rock.loose) { r.mesh = createRockMesh(r.rock); rockGroup.add(r.mesh); syncRock(r); continue; }
      const t = r.body.translation(), q = r.body.rotation();
      fixed.push({ rock: r.rock, position: new THREE.Vector3(t.x, t.y, t.z), quaternion: new THREE.Quaternion(q.x, q.y, q.z, q.w) });
    }
    const merged = createFixedRocksMesh(fixed);
    if (merged) rockGroup.add(merged);
  }
  function syncRock(r) {
    const t = r.body.translation(), q = r.body.rotation();
    r.mesh.position.set(t.x, t.y, t.z); r.mesh.quaternion.set(q.x, q.y, q.z, q.w);
  }

  function update(dt) {
    if (!placed) return;
    acc = Math.min(acc + dt, STEP * MAX_STEPS_PER_FRAME);
    if (terrain) { // the map of real things travels with the car, and the solid patch with the map
      const c = rig.bodies.chassis.translation(), f = rig.forward();
      realMap.follow(c.x, c.z);
      terrain.update(dt, { x: c.x, z: c.z, yaw: Math.atan2(f.x, f.z) });
    }
    const t0 = performance.now();
    let n = 0;
    while (acc >= STEP) { rig.preStep(STEP); phys.world.step(); acc -= STEP; n++; }
    if (n) { stats.stepMs = (performance.now() - t0) / n; stats.steps = n; }

    // Safety net: if the car ever leaves the floor entirely (or the maths blows up), put it back.
    const p = rig.bodies.chassis.translation();
    if (!Number.isFinite(p.x + p.y + p.z) || p.y < -0.5 || p.y > 5) placeCar(home.x, home.z, home.yaw);

    model.sync(rig);
    for (const r of rocks) if (r.rock.loose) syncRock(r);
    carPos.set(p.x, p.y, p.z);
    stage.aimSun(carPos);
  }

  const isUpsideDown = () => rig.up().y < 0.15;
  const carState = () => {
    const t = rig.bodies.chassis.translation(), f = rig.forward();
    return { x: t.x, y: t.y, z: t.z, yaw: Math.atan2(f.x, f.z), upY: rig.up().y, speed: rig.speed() };
  };

  return { phys, rig, model, tune, stats, terrain, roomFor, placeCar, unplace, flipUpright, setRocks, clearRocks, update, isUpsideDown, carState, get placed() { return placed; }, get rockCount() { return rocks.length; } };
}
