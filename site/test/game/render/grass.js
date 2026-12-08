// Grass tufts scattered over the lawn: thousands of tiny clumps of blades in
// one instanced draw. They make the lawn read as grass at RC height.
import * as THREE from 'three';
import { rng } from '../core/math.js';

/**
 * @typedef {import('../sim/Simulation.js').Simulation} Simulation
 * @typedef {import('./materials.js').Materials} Materials
 */

/** One tuft: a few thin, slightly bent blades, dark at the root and light at the tip. */
function tuftGeometry() {
  const r = rng(321);
  const pos = [], col = [];
  const root = new THREE.Color(0x2d4a1c), tip = new THREE.Color(0x9fb85a), c = new THREE.Color();
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + r() * 0.8;
    const height = 0.026 + r() * 0.026, width = 0.0035 + r() * 0.002, lean = 0.2 + r() * 0.35;
    const ox = Math.cos(a) * 0.006, oz = Math.sin(a) * 0.006;
    const dx = Math.cos(a) * height * lean, dz = Math.sin(a) * height * lean;
    const px = -Math.sin(a) * width, pz = Math.cos(a) * width;
    pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, ox + dx, height, oz + dz);
    c.copy(root); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    c.copy(tip).offsetHSL(0, 0, (r() - 0.5) * 0.08); col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // light the blades as if they faced up, so they blend with the lawn
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

/**
 * @param {Simulation} sim
 * @param {Materials} materials
 * @param {'low' | 'medium' | 'high'} detail
 * @returns {THREE.InstancedMesh | null}
 */
export function buildGrass(sim, materials, detail) {
  const target = detail === 'high' ? 14000 : detail === 'medium' ? 7000 : 0;
  if (!target) return null;
  const { bounds } = sim.yard, terrain = sim.terrain, r = rng(654);
  const mesh = new THREE.InstancedMesh(tuftGeometry(), materials.get('grassTuft'), target);
  mesh.name = 'grass';
  mesh.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  let placed = 0;
  for (let tries = 0; placed < target && tries < target * 4; tries++) {
    const x = bounds.x0 + 0.2 + r() * (bounds.x1 - bounds.x0 - 0.4);
    const z = bounds.z0 + 0.2 + r() * (bounds.z1 - bounds.z0 - 0.4);
    if (terrain.dirtAt(x, z) > 0.15) continue;
    const ground = terrain.heightAt(x, z);
    // skip anything standing on the lawn here: slabs, beds, the sandpit, props
    const hit = sim.physics.castRay({ x, y: ground + 3, z }, { x: 0, y: -1, z: 0 }, 3.2, undefined, true);
    if (hit !== null && ground + 3 - hit > ground + 0.012) continue;
    const size = 0.7 + r() * 0.8;
    m.compose(p.set(x, ground - 0.004, z), q.setFromAxisAngle(up, r() * Math.PI * 2), s.set(size, size * (0.8 + r() * 0.5), size));
    mesh.setMatrixAt(placed, m);
    mesh.setColorAt(placed, tint.setRGB(0.8 + r() * 0.25, 0.85 + r() * 0.2, 0.75 + r() * 0.2)); // gentle variety
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
