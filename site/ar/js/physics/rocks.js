// Turns a rock garden description (world/rockgen.js) into Rapier bodies.
import { G, STATIC_WORLD, LOOSE } from './groups.js';
import { add, qMul, qRot, qYaw } from '../util/vec.js';

export function createRockBodies(RAPIER, world, garden, origin = { x: 0, z: 0 }, yaw = 0) {
  const q0 = qYaw(yaw);
  const out = [];
  for (const rock of garden) {
    // fixed rocks sit a hair into the floor so there is never a visible gap under them
    const p = add({ x: origin.x, y: 0, z: origin.z }, qRot(q0, { x: rock.x, y: rock.loose ? 0.003 : -0.002, z: rock.z }));
    const desc = rock.loose
      ? RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.4).setAngularDamping(1.0)
      : RAPIER.RigidBodyDesc.fixed();
    const shape = RAPIER.ColliderDesc.convexHull(rock.points);
    if (!shape) continue;
    const body = world.createRigidBody(desc.setTranslation(p.x, p.y, p.z).setRotation(qMul(q0, qYaw(rock.yaw))));
    shape.setFriction(1.0).setRestitution(0.05).setCollisionGroups(rock.loose ? LOOSE : STATIC_WORLD(G.ROCK));
    if (rock.loose) shape.setDensity(3200);
    world.createCollider(shape, body);
    out.push({ rock, body });
  }
  return out;
}

export function removeRockBodies(world, rocks) {
  for (const r of rocks) world.removeRigidBody(r.body);
}
