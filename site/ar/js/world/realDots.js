// Shows what the phone has picked up: a small dot on top of every real thing near the car.
// Gold for low things, orange for taller ones, dark red for walls and anything else too tall to climb.
// Redrawn a few times a second, only when the map changes.
import * as THREE from 'three';

export function createRealDots(stage, map, { max = 6000, radius = 2.4 } = {}) {
  const geo = new THREE.CircleGeometry(map.cell * 0.34, 6); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  stage.worldRoot.add(mesh);

  const low = new THREE.Color(0xd9a62e), high = new THREE.Color(0xd94e16), wall = new THREE.Color(0xb3260e), tint = new THREE.Color(), m = new THREE.Matrix4();
  let on = true, version = -1, since = 1, cx = Infinity, cz = Infinity;

  function redraw(x, z) {
    let k = 0;
    map.forEachSolid(x, z, radius, (px, pz, h, isTall) => {
      if (k >= max) return;
      m.makeTranslation(px, h + 0.003, pz); mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, isTall ? wall : tint.copy(low).lerp(high, Math.min(1, h / map.top)));
      k++;
    });
    mesh.count = k;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    version = map.state.version; since = 0; cx = x; cz = z;
  }

  return {
    mesh,
    get on() { return on; },
    get count() { return mesh.count; },
    setOn(v) { on = !!v; if (!on) mesh.visible = false; else version = -1; },
    // active: false while there is nothing to show (not in AR, or the car is not placed)
    update(dt, x, z, active) {
      if (!on || !active) { mesh.visible = false; return; }
      mesh.visible = true;
      since += dt;
      if (since >= 0.25 && (map.state.version !== version || Math.hypot(x - cx, z - cz) > 0.3)) redraw(x, z);
    },
  };
}
