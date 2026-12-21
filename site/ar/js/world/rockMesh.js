// Meshes for the rock garden. Each mesh is the convex hull of the same points the physics uses.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let rockMaterial = null;
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

function rockGeometry(rock) {
  const pts = [];
  for (let i = 0; i < rock.points.length; i += 3) pts.push(new THREE.Vector3(rock.points[i], rock.points[i + 1], rock.points[i + 2]));
  const geo = new ConvexGeometry(pts); // flat-shaded facets
  const pos = geo.attributes.position, nrm = geo.attributes.normal;
  const base = new THREE.Color(rock.tint), col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // one shade per facet (triangles of a facet share a normal), darker towards the floor
    const facet = 0.84 + 0.26 * hash(Math.round(nrm.getX(i) * 50), Math.round(nrm.getY(i) * 50), Math.round(nrm.getZ(i) * 50));
    const height = Math.min(1, pos.getY(i) / Math.max(rock.h, 1e-3));
    const shade = facet * (0.66 + 0.34 * Math.min(1, height * 1.8));
    col[i * 3] = base.r * shade; col[i * 3 + 1] = base.g * shade; col[i * 3 + 2] = base.b * shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
const material = () => (rockMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 }));
const asMesh = (geo) => { const m = new THREE.Mesh(geo, material()); m.castShadow = true; m.receiveShadow = true; return m; };

// A loose rock: its own mesh, moved every frame to follow its physics body.
export function createRockMesh(rock) { return asMesh(rockGeometry(rock)); }

// All the fixed rocks as a single mesh (one draw call). `placed` items are { rock, position, quaternion }.
export function createFixedRocksMesh(placed) {
  const m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const geos = placed.map(({ rock, position, quaternion }) => rockGeometry(rock).applyMatrix4(m4.compose(position, quaternion, one)));
  if (!geos.length) return null;
  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  return asMesh(merged);
}
