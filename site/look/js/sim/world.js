// Copied from the AR game (site/ar) for the look test. The real game gets its own copy in site/test/game/sim.
// The physics world: gravity, solver settings sized for toy-scale objects, and the floor.
import { G, STATIC_WORLD } from './groups.js';

export const STEP = 1 / 240; // fixed physics step (seconds)
export const FLOOR_HALF = 50; // metres from the middle to the edge of the solid floor

export function createPhysicsWorld(RAPIER) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  world.lengthUnit = 0.1; // typical object is ~10 cm, so tolerances scale down with it
  world.numSolverIterations = 6;

  // The floor is the plane y = 0. Keep this slab modest: with one 400 m wide the car sank into it and
  // crept sideways at rest (the physics loses precision against a huge shape). 100 m is solid.
  const floorBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  const floor = world.createCollider(
    RAPIER.ColliderDesc.cuboid(FLOOR_HALF, 0.5, FLOOR_HALF).setFriction(1.0).setRestitution(0.05).setCollisionGroups(STATIC_WORLD(G.GROUND)), floorBody);

  return { world, floor, floorBody };
}
