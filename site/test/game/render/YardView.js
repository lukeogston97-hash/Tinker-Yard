// Draws the yard: the ground from the simulation's heightfield, grass, every
// placed prop, the loose props (moved by physics) and the neighbourhood beyond
// the fence. Everything that never moves is merged into a few big meshes.
import * as THREE from 'three';
import { buildProp } from './props/index.js';
import { foliageBlob } from './props/foliage.js';
import { batchStatic } from './batch.js';
import { LooseProps } from './LooseProps.js';
import { buildGrass } from './grass.js';
import { rng } from '../core/math.js';

/**
 * @typedef {import('../sim/Simulation.js').Simulation} Simulation
 * @typedef {import('./materials.js').Materials} Materials
 */

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

/**
 * Sets an object's pose between two simulated poses.
 * @param {THREE.Object3D} obj @param {Float64Array} prev @param {Float64Array} curr @param {number} alpha
 */
export function applyPose(obj, prev, curr, alpha) {
  obj.position.set(
    prev[0] + (curr[0] - prev[0]) * alpha,
    prev[1] + (curr[1] - prev[1]) * alpha,
    prev[2] + (curr[2] - prev[2]) * alpha,
  );
  qa.set(prev[3], prev[4], prev[5], prev[6]);
  qb.set(curr[3], curr[4], curr[5], curr[6]);
  obj.quaternion.slerpQuaternions(qa, qb, alpha);
}

export class YardView {
  /**
   * @param {Simulation} sim
   * @param {THREE.Scene} scene
   * @param {Materials} materials
   * @param {'low' | 'medium' | 'high'} detail
   */
  constructor(sim, scene, materials, detail) {
    this.group = new THREE.Group();
    this.group.name = 'yard';
    scene.add(this.group);
    const ctx = { materials, detail };

    this.group.add(this.#ground(sim, materials));
    /** @type {THREE.Object3D | null} */
    this.shed = null;
    for (const s of sim.statics) {
      const obj = buildProp(s.typeKey, s.params, ctx);
      obj.position.set(...s.pos);
      obj.rotation.y = s.yaw;
      obj.name = s.id;
      this.group.add(obj);
      if (s.typeKey === 'shed') this.shed = obj;
    }
    const grass = buildGrass(sim, materials, detail);
    if (grass) this.group.add(grass);
    this.group.add(this.#surroundings(sim.yard.surroundings, materials, detail));
    batchStatic(this.group); // everything that never moves: a few draws instead of hundreds
    this.loose = new LooseProps(sim.props.values(), scene, ctx);
  }

  /** @param {Simulation} sim @param {Materials} materials */
  #ground(sim, materials) {
    const t = sim.terrain;
    const nx = t.cols + 1, nz = t.rows + 1;
    const pos = new Float32Array(nx * nz * 3);
    const dirt = new Float32Array(nx * nz);
    for (let j = 0; j < nx; j++) {
      for (let i = 0; i < nz; i++) {
        const k = i * nx + j, src = i + j * nz;
        pos[k * 3] = -t.sizeX / 2 + j * t.cell;
        pos[k * 3 + 1] = t.heights[src];
        pos[k * 3 + 2] = -t.sizeZ / 2 + i * t.cell;
        dirt[k] = t.dirt[src];
      }
    }
    const idx = [];
    for (let i = 0; i < nz - 1; i++) {
      for (let j = 0; j < nx - 1; j++) {
        const a = i * nx + j, b = a + 1, c = a + nx, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('dirt', new THREE.BufferAttribute(dirt, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, materials.ground());
    ground.receiveShadow = true;
    ground.name = 'ground';
    // a wider skirt so nothing shows through under the fences
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x55703a, roughness: 1 }));
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = -0.06;
    const group = new THREE.Group();
    group.add(ground, skirt);
    return group;
  }

  /**
   * Neighbours' trees and roofs over the fence, for depth. Scenery only: nothing to hit.
   * @param {typeof import('../config/yard.js').YARD.surroundings} surroundings
   * @param {Materials} materials @param {string} detail
   */
  #surroundings(surroundings, materials, detail) {
    const group = new THREE.Group();
    group.name = 'surroundings';
    const r = rng(404);
    const foliage = materials.get('foliage');
    let seed = 0;
    for (const [x, z, size, height] of surroundings.trees) {
      // a tree is two or three overlapping crowns on a trunk
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, height, 8), materials.get('bark'));
      trunk.position.set(x, height / 2, z);
      group.add(trunk);
      const crowns = detail === 'low' ? 2 : 5 + Math.round(r() * 2);
      for (let c = 0; c < crowns; c++) {
        const s = size * (c === 0 ? 0.75 : 0.4 + r() * 0.25);
        const a = r() * Math.PI * 2, out = c === 0 ? 0 : size * (0.45 + r() * 0.3);
        const crown = new THREE.Mesh(foliageBlob(seed++, 'distant', detail === 'low' ? 2 : 3), foliage);
        crown.scale.set(s, s * (0.8 + r() * 0.3), s);
        crown.position.set(x + Math.cos(a) * out, height + (c === 0 ? 0 : (r() - 0.35) * size * 0.9), z + Math.sin(a) * out);
        crown.rotation.y = r() * Math.PI;
        group.add(crown);
      }
    }
    for (const [x, z, w, d, yaw] of surroundings.roofs) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.62, 2.2, 4), materials.get('roof'));
      roof.position.set(x, 3.6, z);
      roof.rotation.y = Math.PI / 4 + yaw;
      roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      group.add(roof);
    }
    return group;
  }

  /** @param {number} alpha blend between the last two physics steps */
  update(alpha) {
    this.loose.update(alpha);
  }
}
