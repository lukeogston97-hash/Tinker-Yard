// Small modelling helpers shared by the prop builders.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** A mesh that casts and receives shadows. @param {THREE.BufferGeometry} g @param {THREE.Material} m @param {boolean} [cast] */
export function mesh(g, m, cast = true) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}

/**
 * Adds a box to a group, positioned by its centre.
 * @param {THREE.Object3D} parent @param {THREE.Material} m @param {number} w @param {number} h @param {number} d
 * @param {[number, number, number]} pos @param {{ rot?: [number, number, number], round?: number }} [opts]
 */
export function addBox(parent, m, w, h, d, pos, opts = {}) {
  const g = opts.round ? new RoundedBoxGeometry(w, h, d, 2, opts.round) : new THREE.BoxGeometry(w, h, d);
  const o = mesh(g, m);
  o.position.set(...pos);
  if (opts.rot) o.rotation.set(...opts.rot);
  parent.add(o);
  return o;
}

/**
 * Adds a cylinder between two points.
 * @param {THREE.Object3D} parent @param {THREE.Material} m @param {THREE.Vector3Like} a @param {THREE.Vector3Like} b
 * @param {number} r @param {number} [segments] @param {number} [r2] radius at b (tapered)
 */
export function addRod(parent, m, a, b, r, segments = 10, r2 = r) {
  const from = new THREE.Vector3(a.x, a.y, a.z), to = new THREE.Vector3(b.x, b.y, b.z);
  const dir = to.clone().sub(from);
  const o = mesh(new THREE.CylinderGeometry(r2, r, dir.length(), segments), m);
  o.position.copy(from).addScaledVector(dir, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(o);
  return o;
}

/** Shorthand for a vector. @param {number} x @param {number} y @param {number} z */
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Revolves a profile of [radius, y] points around Y. @param {number[][]} points @param {number} [segments] */
export function lathe(points, segments = 32) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

/**
 * Corrugated sheet in the XY plane, ribs vertical.
 * @param {number} w @param {number} h @param {number} [pitch] @param {number} [depth]
 */
export function corrugated(w, h, pitch = 0.19, depth = 0.014) {
  const ribs = Math.max(1, Math.round(w / pitch));
  const g = new THREE.PlaneGeometry(w, h, ribs * 6, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + w / 2;
    const phase = ((x / pitch) % 1 + 1) % 1;
    // trapezoidal rib: flat pan, slope, crown
    const rib = phase < 0.35 ? 0 : phase < 0.5 ? (phase - 0.35) / 0.15 : phase < 0.85 ? 1 : 1 - (phase - 0.85) / 0.15;
    p.setZ(i, rib * depth);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Corrugated round tank wall (open cylinder) with wavy ribs around it.
 * @param {number} radius @param {number} height @param {number} [ribs] @param {number} [depth]
 */
export function corrugatedCylinder(radius, height, ribs = 64, depth = 0.012) {
  const g = new THREE.CylinderGeometry(radius, radius, height, ribs * 4, 1, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const r = radius + Math.sin(a * ribs) * depth;
    p.setXYZ(i, Math.cos(a) * r, p.getY(i), Math.sin(a) * r);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A tube along a path whose radius changes along the way (trunks, branches).
 * @param {THREE.Vector3[]} points @param {number[]} radii one per point @param {number} [radial]
 */
export function taperedTube(points, radii, radial = 10) {
  const pos = [], idx = [];
  const tangent = new THREE.Vector3(), normal = new THREE.Vector3(), binormal = new THREE.Vector3(), ref = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    tangent.subVectors(next, prev).normalize();
    if (Math.abs(tangent.dot(ref)) > 0.9) ref.set(0, 0, 1);
    normal.crossVectors(tangent, ref).normalize();
    binormal.crossVectors(tangent, normal).normalize();
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const c = Math.cos(a) * radii[i], s = Math.sin(a) * radii[i];
      pos.push(points[i].x + normal.x * c + binormal.x * s, points[i].y + normal.y * c + binormal.y * s, points[i].z + normal.z * c + binormal.z * s);
    }
  }
  for (let i = 0; i < points.length - 1; i++) {
    for (let k = 0; k < radial; k++) {
      const a = i * (radial + 1) + k, b = a + radial + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
