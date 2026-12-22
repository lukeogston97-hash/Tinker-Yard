// Loads the models (made in Blender, see art/) and colours them from the current look.
//
// Every mesh in a model names a material role. All meshes with the same role share one
// material, so changing a look recolours everything at once.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SURFACES } from '../config/looks.js';

export async function loadModels(names, base = './models/') {
  const loader = new GLTFLoader();
  const sources = new Map(); // name -> { nodes: Map(nodeName -> Object3D) }
  const roles = new Map(); // role -> material
  const tints = new Map(); // "role>role" swaps made for single objects
  let look = null;

  function material(role) {
    let m = roles.get(role);
    if (!m) {
      const s = { ...SURFACES.default, ...(SURFACES[role] || {}) };
      m = new THREE.MeshStandardMaterial({ roughness: s.roughness, metalness: s.metalness });
      m.name = role; m.userData.glow = s.glow || 0;
      roles.set(role, m);
      if (look) paint(m, role);
    }
    return m;
  }
  function paint(m, role) {
    const hex = look.roles[role] ?? '#ff00ff'; // loud pink: a role this look forgot
    m.color.set(hex);
    if (m.userData.glow) { m.emissive.set(hex); m.emissiveIntensity = m.userData.glow; }
  }

  await Promise.all(names.map(async (name) => {
    const gltf = await loader.loadAsync(`${base}${name}.glb`);
    const nodes = new Map();
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.material = material(o.material.name);
      o.castShadow = true; o.receiveShadow = true;
    });
    // a node is a top-level object of the file (a part that moves on its own); its meshes go with it
    for (const child of [...gltf.scene.children]) nodes.set(child.name, child);
    sources.set(name, { scene: gltf.scene, nodes });
  }));

  // A fresh copy of a model, or of one named part of it. swap: { fromRole: toRole } for this copy only.
  function make(name, { node = null, swap = null } = {}) {
    const src = sources.get(name);
    if (!src) throw new Error(`no model called ${name}`);
    const from = node ? src.nodes.get(node) : src.scene;
    if (!from) throw new Error(`model ${name} has no part called ${node}`);
    const copy = from.clone(true);
    if (node) { copy.position.set(0, 0, 0); copy.quaternion.identity(); }
    if (swap) copy.traverse((o) => { if (o.isMesh && swap[o.material.name]) { tints.set(`${o.material.name}>${swap[o.material.name]}`, 1); o.material = material(swap[o.material.name]); } });
    return copy;
  }

  // Corner points of a model, for building its solid shape in the physics.
  function points(name) {
    const out = [];
    const v = new THREE.Vector3();
    const src = sources.get(name).scene;
    src.updateMatrixWorld(true);
    src.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); }
    });
    return new Float32Array(out);
  }

  function applyLook(next) { look = next; for (const [role, m] of roles) paint(m, role); }

  return { make, points, applyLook, material, roles };
}
