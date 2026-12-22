// Little puffs kicked up behind the driven wheels. Solid, faceted and quick, in keeping with
// the look: they grow, drift and shrink away, with no see-through smoke.
import * as THREE from 'three';

export function createDust(max = 56) {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, flatShading: true });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), material, max);
  mesh.frustumCulled = false;
  const puffs = Array.from({ length: max }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, spin: 0 }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), at = new THREE.Vector3();
  let next = 0;

  function puff(x, y, z, vx, vz, size) {
    const p = puffs[next]; next = (next + 1) % max;
    p.life = 1; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = 0.12 + Math.random() * 0.1; p.vz = vz; p.size = size; p.spin = Math.random() * 6;
  }

  function update(dt) {
    for (let i = 0; i < max; i++) {
      const p = puffs[i];
      if (p.life > 0) {
        p.life -= dt / 0.65;
        const drag = Math.exp(-3 * dt);
        p.vx *= drag; p.vz *= drag; p.vy *= drag;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      const k = p.life <= 0 ? 0 : p.life > 0.75 ? (1 - p.life) / 0.25 : p.life / 0.75; // pops out, then shrinks away
      s.setScalar(Math.max(1e-4, p.size * k));
      e.set(p.spin, p.spin * 1.7, 0); q.setFromEuler(e);
      m.compose(at.set(p.x, p.y, p.z), q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  // Dust is the colour of the track's dirt: a shade off the ground, so it shows against it.
  function applyLook(look) { material.color.set(look.ground).lerp(new THREE.Color(look.track), 0.75); }

  update(0);
  return { mesh, puff, update, applyLook };
}
