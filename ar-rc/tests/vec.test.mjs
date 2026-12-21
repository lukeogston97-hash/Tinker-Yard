// The small vector and quaternion helpers the physics leans on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { add, sub, scale, dot, cross, len, norm, qMul, qConj, qAxisAngle, qRot, qYaw, clamp, approach } from '../../site/ar/js/util/vec.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const nearV = (a, b, eps = 1e-9) => { near(a.x, b.x, eps); near(a.y, b.y, eps); near(a.z, b.z, eps); };

test('vectors', () => {
  nearV(add({ x: 1, y: 2, z: 3 }, { x: 4, y: 5, z: 6 }), { x: 5, y: 7, z: 9 });
  nearV(sub({ x: 1, y: 2, z: 3 }, { x: 4, y: 5, z: 6 }), { x: -3, y: -3, z: -3 });
  nearV(scale({ x: 1, y: -2, z: 3 }, 2), { x: 2, y: -4, z: 6 });
  near(dot({ x: 1, y: 2, z: 3 }, { x: 4, y: 5, z: 6 }), 32);
  nearV(cross({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), { x: 0, y: 0, z: 1 });
  near(len({ x: 3, y: 4, z: 0 }), 5);
  near(len(norm({ x: 3, y: 4, z: 12 })), 1);
});

test('rotations', () => {
  const quarterTurn = qAxisAngle({ x: 0, y: 1, z: 0 }, Math.PI / 2);
  nearV(qRot(quarterTurn, { x: 0, y: 0, z: 1 }), { x: 1, y: 0, z: 0 });            // yaw turns forward (+Z) towards +X
  nearV(qRot(qYaw(Math.PI / 2), { x: 0, y: 0, z: 1 }), { x: 1, y: 0, z: 0 });
  nearV(qRot(qMul(quarterTurn, qConj(quarterTurn)), { x: 1, y: 2, z: 3 }), { x: 1, y: 2, z: 3 });
  nearV(qRot(qMul(quarterTurn, quarterTurn), { x: 0, y: 0, z: 1 }), { x: 0, y: 0, z: -1 });
});

test('clamp and approach', () => {
  assert.equal(clamp(5, 0, 1), 1); assert.equal(clamp(-5, 0, 1), 0); assert.equal(clamp(0.5, 0, 1), 0.5);
  assert.equal(approach(0, 1, 0.25), 0.25); assert.equal(approach(0.9, 1, 0.25), 1); assert.equal(approach(1, 0, 0.25), 0.75);
});
