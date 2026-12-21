// The physics world: gravity, solver settings sized for toy-scale objects, and the floor.
import { G, STATIC_WORLD } from './groups.js';

export const STEP = 1 / 240; // fixed physics step (seconds)

export function createPhysicsWorld(RAPIER) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  world.lengthUnit = 0.1; // typical object is ~10 cm, so tolerances scale down with it
  world.numSolverIterations = 6;

  // The floor is the plane y = 0 in game space (in AR, game space is pinned to the real floor).
  const floorBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  const floor = world.createCollider(
    RAPIER.ColliderDesc.cuboid(50, 0.5, 50).setFriction(1.0).setRestitution(0.05).setCollisionGroups(STATIC_WORLD(G.GROUND)), floorBody);

  return { world, floor, floorBody };
}
