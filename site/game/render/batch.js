// Draw-call batching. Models are built from many small parts because that is
// easy to write and change; the GPU prefers few big meshes. batchStatic merges
// every part that never moves on its own and shares a material into one mesh,
// so the picture is the same but drawing it costs a fraction of the calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Set `userData.noBatch = true` on an object to keep it (and its children) separate. */
export const NO_BATCH = 'noBatch';

const toRoot = new THREE.Matrix4();
const rootInverse = new THREE.Matrix4();

/**
 * Merges the static meshes under `root` by material and shadow settings.
 * Meshes keep their look; the originals are removed. Lights, points, lines,
 * instanced meshes and anything marked noBatch are left alone.
 * @param {THREE.Object3D} root
 * @returns {number} how many meshes were merged away
 */
export function batchStatic(root) {
  root.updateMatrixWorld(true);
  rootInverse.copy(root.matrixWorld).invert();

  /** @type {Map<string, { material: THREE.Material, cast: boolean, receive: boolean, meshes: THREE.Mesh[] }>} */
  const buckets = new Map();
  collect(root, buckets, true);

  let removed = 0;
  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;
    const geometries = bucket.meshes.map((mesh) => prepare(mesh, bucket.material));
    const merged = mergeGeometries(geometries, false);
    for (const g of geometries) g.dispose();
    if (!merged) continue; // incompatible parts: leave them as they were
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.name = `batch:${bucket.material.name || bucket.material.type}`;
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    root.add(mesh);
    for (const m of bucket.meshes) m.removeFromParent();
    removed += bucket.meshes.length - 1;
  }
  return removed;
}

/**
 * @param {THREE.Object3D} obj
 * @param {Map<string, { material: THREE.Material, cast: boolean, receive: boolean, meshes: THREE.Mesh[] }>} buckets
 * @param {boolean} isRoot
 */
function collect(obj, buckets, isRoot) {
  if (!isRoot && obj.userData[NO_BATCH]) return;
  const mesh = /** @type {THREE.Mesh} */ (obj);
  if (mesh.isMesh && !(/** @type {any} */ (mesh).isInstancedMesh) && !(/** @type {any} */ (mesh).isSkinnedMesh)
      && !Array.isArray(mesh.material) && mesh.visible && !mesh.morphTargetInfluences) {
    const material = /** @type {THREE.Material} */ (mesh.material);
    const key = `${material.uuid}|${mesh.castShadow}|${mesh.receiveShadow}|${mesh.renderOrder}`;
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, (bucket = { material, cast: mesh.castShadow, receive: mesh.receiveShadow, meshes: [] }));
    bucket.meshes.push(mesh);
  }
  for (const child of obj.children) collect(child, buckets, false);
}

/**
 * A copy of the mesh's geometry in the root's frame, reduced to the attributes
 * every part of a batch shares: position, normal, uv and (when the material
 * uses them) vertex colours.
 * @param {THREE.Mesh} mesh @param {THREE.Material} material
 */
function prepare(mesh, material) {
  const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const count = source.attributes.position.count;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', source.attributes.position.clone());
  if (source.attributes.normal) g.setAttribute('normal', source.attributes.normal.clone());
  else { g.computeVertexNormals(); }
  g.setAttribute('uv', source.attributes.uv ? source.attributes.uv.clone() : new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  if (/** @type {any} */ (material).vertexColors) {
    const colors = source.attributes.color;
    g.setAttribute('color', colors && colors.itemSize === 3 ? colors.clone() : new THREE.Float32BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  }
  source.dispose();

  toRoot.multiplyMatrices(rootInverse, mesh.matrixWorld);
  g.applyMatrix4(toRoot); // also transforms normals
  if (toRoot.determinant() < 0) flipWinding(g); // mirrored parts would otherwise face inwards
  return g;
}

/** Reverses triangle winding of a non-indexed geometry. @param {THREE.BufferGeometry} g */
function flipWinding(g) {
  for (const attribute of Object.values(g.attributes)) {
    const a = /** @type {THREE.BufferAttribute} */ (attribute);
    const n = a.itemSize;
    for (let i = 0; i + 2 < a.count; i += 3) {
      for (let k = 0; k < n; k++) {
        const second = a.array[(i + 1) * n + k];
        a.array[(i + 1) * n + k] = a.array[(i + 2) * n + k];
        a.array[(i + 2) * n + k] = second;
      }
    }
    a.needsUpdate = true;
  }
}
