// Set dressing for the main menu shot only: sparks of low sun caught in the
// hedge. The menu's depth of field turns them into soft bokeh, as in the
// approved menu art. Hidden whenever the depth of field is off.
import * as THREE from 'three';
import { rng } from '../core/math.js';

/** @typedef {import('../config/yard.js').GlintArea} GlintArea */

/**
 * One instanced mesh (a single draw) of tiny over-bright spheres.
 * @param {GlintArea[]} areas world-space boxes to scatter glints in
 * @param {number} [seed]
 */
export function buildSunGlints(areas, seed = 99) {
  const total = areas.reduce((n, a) => n + a.count, 0);
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.2, 2.4), fog: false });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), material, total);
  mesh.name = 'sun-glints';
  const r = rng(seed);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  let i = 0;
  for (const a of areas) {
    for (let k = 0; k < a.count; k++) {
      p.set(a.min[0] + r() * (a.max[0] - a.min[0]), a.min[1] + r() * (a.max[1] - a.min[1]), a.min[2] + r() * (a.max[2] - a.min[2]));
      const radius = 0.05 + r() * 0.08;
      mesh.setMatrixAt(i++, m.compose(p, q, s.setScalar(radius)));
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.visible = false;
  return mesh;
}
