// Draws the loose props the physics moves (cones, balls, bins, boxes...).
// Every copy of a kind shares its geometry: one instanced draw per material
// per kind, however many are in the yard.
import * as THREE from 'three';
import { buildProp } from './props/index.js';
import { partsByMaterial } from './batch.js';

/**
 * @typedef {import('../sim/Prop.js').Prop} Prop
 * @typedef {import('./props/index.js').BuildContext} BuildContext
 * @typedef {{ props: Prop[], meshes: THREE.InstancedMesh[] }} Kind
 */

const pos = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), q = new THREE.Quaternion();
const matrix = new THREE.Matrix4();

export class LooseProps {
  /** @param {Iterable<Prop>} props @param {THREE.Object3D} parent @param {BuildContext} ctx */
  constructor(props, parent, ctx) {
    this.group = new THREE.Group();
    this.group.name = 'loose-props';
    parent.add(this.group);
    /** @type {Map<string, Prop[]>} props of the same kind and settings look the same */
    const byLook = new Map();
    for (const p of props) {
      const key = `${p.typeKey}|${JSON.stringify(p.params)}`;
      const list = byLook.get(key) ?? [];
      list.push(p);
      byLook.set(key, list);
    }
    /** @type {Kind[]} */
    this.kinds = [];
    for (const list of byLook.values()) {
      const look = buildProp(list[0].typeKey, list[0].params, ctx);
      const meshes = partsByMaterial(look).map((part) => {
        const m = new THREE.InstancedMesh(part.geometry, part.material, list.length);
        m.castShadow = part.cast;
        m.receiveShadow = part.receive;
        m.frustumCulled = false; // copies roam the whole yard
        this.group.add(m);
        return m;
      });
      this.kinds.push({ props: list, meshes });
    }
    this.update(1);
  }

  /** @param {number} alpha blend between the last two physics steps */
  update(alpha) {
    for (const { props, meshes } of this.kinds) {
      for (let i = 0; i < props.length; i++) {
        const { prev, curr } = props[i];
        pos.set(prev[0] + (curr[0] - prev[0]) * alpha, prev[1] + (curr[1] - prev[1]) * alpha, prev[2] + (curr[2] - prev[2]) * alpha);
        qa.set(prev[3], prev[4], prev[5], prev[6]);
        qb.set(curr[3], curr[4], curr[5], curr[6]);
        q.slerpQuaternions(qa, qb, alpha);
        matrix.compose(pos, q, scale);
        for (const m of meshes) m.setMatrixAt(i, matrix);
      }
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    }
  }
}
