// Shared set-up for the Node physics tests: same Rapier build and same code the browser runs.
import RAPIER from '../../site/ar/vendor/rapier/rapier.mjs';
import { createCrawlerRig } from '../../site/ar/js/physics/crawlerRig.js';
import { CRAWLER_SPEC, CRAWLER_TUNE } from '../../site/ar/js/vehicles/crawlerSpec.js';
import { createPhysicsWorld, STEP } from '../../site/ar/js/physics/world.js';
import { G, STATIC_WORLD } from '../../site/ar/js/physics/groups.js';
import { qIdent, qRot } from '../../site/ar/js/util/vec.js';

await RAPIER.init();
export { RAPIER, STEP, CRAWLER_SPEC, CRAWLER_TUNE, G, STATIC_WORLD };

export function scene(tuneOverrides = {}) {
  const phys = createPhysicsWorld(RAPIER);
  const tune = { ...CRAWLER_TUNE, ...tuneOverrides };
  const car = createCrawlerRig(RAPIER, phys.world, CRAWLER_SPEC, tune);
  const run = (seconds, each) => {
    const n = Math.round(seconds / STEP);
    for (let i = 0; i < n; i++) { car.preStep(STEP); phys.world.step(); if (each) each(i * STEP); }
  };
  const box = (half, at, rot = qIdent(), friction = 1.0) => {
    const b = phys.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(at[0], at[1], at[2]).setRotation(rot));
    phys.world.createCollider(RAPIER.ColliderDesc.cuboid(half[0], half[1], half[2]).setFriction(friction).setCollisionGroups(STATIC_WORLD(G.ROCK)), b);
    return b;
  };
  const pos = () => car.bodies.chassis.translation();
  const upY = () => qRot(car.bodies.chassis.rotation(), { x: 0, y: 1, z: 0 }).y;
  const finite = () => Object.values(car.bodies).every((b) => { const t = b.translation(), v = b.linvel(); return [t.x, t.y, t.z, v.x, v.y, v.z].every(Number.isFinite); });
  const maxSpeed = () => Math.max(...Object.values(car.bodies).map((b) => { const v = b.linvel(); return Math.hypot(v.x, v.y, v.z); }));
  return { phys, world: phys.world, car, tune, run, box, pos, upY, finite, maxSpeed };
}
