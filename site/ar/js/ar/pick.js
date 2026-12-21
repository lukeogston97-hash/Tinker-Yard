// Screen point -> point on the game floor (the plane y = 0 inside the world root).
import * as THREE from 'three';

const o = new THREE.Vector3(), d = new THREE.Vector3(), inv = new THREE.Matrix4(), invProj = new THREE.Matrix4();

// The element that fills the view (in AR, the overlay; the camera picture is exactly as big as it is).
let surface = null;
export function setPickSurface(el) { surface = el; }

// viewWorld: the camera's world matrix. viewProj: its projection matrix. Returns {x, z} in game space, or null.
export function screenToFloor(clientX, clientY, viewWorld, viewProj, worldRoot, maxDistance = 12) {
  const r = surface ? surface.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  const x = ((clientX - r.left) / r.width) * 2 - 1, y = -((clientY - r.top) / r.height) * 2 + 1;
  invProj.copy(viewProj).invert();
  o.setFromMatrixPosition(viewWorld);
  d.set(x, y, 0.5).applyMatrix4(invProj).applyMatrix4(viewWorld).sub(o).normalize();
  inv.copy(worldRoot.matrixWorld).invert();
  o.applyMatrix4(inv); d.transformDirection(inv);
  if (d.y > -1e-3) return null; // at or above the horizon
  const t = -o.y / d.y;
  return t > maxDistance ? null : { x: o.x + d.x * t, z: o.z + d.z * t };
}

// Camera position expressed in game space.
export function cameraInGame(viewWorld, worldRoot, out = new THREE.Vector3()) {
  return out.setFromMatrixPosition(viewWorld).applyMatrix4(inv.copy(worldRoot.matrixWorld).invert());
}
