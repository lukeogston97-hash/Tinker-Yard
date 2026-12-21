// The flat white guides drawn on the floor: the placement reticle (with the outline of where the
// rocks will land) and the "set the car down here" marker used by press-and-hold.
import * as THREE from 'three';

const mat = (opacity) => new THREE.MeshBasicMaterial({ color: 0xf2f1ee, transparent: true, opacity, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const flat = (geo, m) => { geo.rotateX(-Math.PI / 2); const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 20; return mesh; };
const ring = (r, w, opacity) => flat(new THREE.RingGeometry(r - w, r, 56), mat(opacity));
// A thin strip from (x1,z1) to (x2,z2) lying on the floor.
function strip(x1, z1, x2, z2, w, m) {
  const len = Math.hypot(x2 - x1, z2 - z1), g = new THREE.PlaneGeometry(w, len);
  const s = flat(g, m); s.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); s.rotation.y = Math.atan2(x2 - x1, z2 - z1); return s;
}
function chevron(z, size, m) {
  const g = new THREE.Group();
  g.add(strip(-size, z - size, 0, z, 0.012, m), strip(size, z - size, 0, z, 0.012, m));
  return g;
}
function cornerMarks(x0, z0, x1, z1, len, m) {
  const g = new THREE.Group(), w = 0.008;
  for (const [x, sx] of [[x0, 1], [x1, -1]]) for (const [z, sz] of [[z0, 1], [z1, -1]]) g.add(strip(x, z, x + sx * len, z, w, m), strip(x, z, x, z + sz * len, w, m));
  return g;
}

export function createMarkers(stage) {
  // Reticle: lives in the scene (AR reference space); its matrix is set from the floor hit.
  const reticle = new THREE.Group(); reticle.matrixAutoUpdate = false; reticle.visible = false;
  const solid = mat(0.95), faint = mat(0.5);
  reticle.add(ring(0.17, 0.012, 0.95), chevron(0.11, 0.05, solid));
  reticle.add(cornerMarks(-0.45, 0.3, 0.45, 1.26, 0.09, faint)); // where the rock garden will go
  stage.scene.add(reticle);

  // Drop marker: lives in the world root (game space).
  const drop = new THREE.Group(); drop.visible = false;
  drop.add(ring(0.2, 0.014, 0.95), ring(0.135, 0.005, 0.5), chevron(0.12, 0.055, solid));
  drop.position.y = 0.002;
  stage.worldRoot.add(drop);

  return {
    reticle, drop,
    showReticle(matrix) { reticle.matrix.copy(matrix); reticle.matrixWorldNeedsUpdate = true; reticle.visible = true; },
    hideReticle() { reticle.visible = false; },
    showDrop(x, z, yaw) { drop.position.set(x, 0.002, z); drop.rotation.y = yaw; drop.visible = true; },
    hideDrop() { drop.visible = false; },
  };
}
