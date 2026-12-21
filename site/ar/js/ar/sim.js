// Practice room: no camera and no AR, just a tiled floor and a camera that behaves like someone
// standing there filming the car with their phone. Also the backdrop for the start screen
// (showroom mode: the camera circles the car), and what the automated tests drive around in.
import * as THREE from 'three';
import { screenToFloor } from './pick.js';

function tileTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#8f949b'; x.fillRect(0, 0, 512, 512);
  // faint mottling so the floor is not a flat colour
  for (let i = 0; i < 2600; i++) {
    const v = 120 + Math.random() * 60; x.fillStyle = `rgba(${v},${v + 2},${v + 5},0.07)`;
    const s = 4 + Math.random() * 22; x.fillRect(Math.random() * 512, Math.random() * 512, s, s * (0.4 + Math.random()));
  }
  x.strokeStyle = 'rgba(88,92,98,0.95)'; x.lineWidth = 5; x.strokeRect(0, 0, 512, 512); // grout
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function createSimRoom(stage) {
  const { scene, camera, worldRoot } = stage;
  const TILE = 0.6, SIZE = 30;
  const tex = tileTexture(); tex.repeat.set(SIZE / TILE, SIZE / TILE);
  // low envMapIntensity: the overhead light does the work on the floor, so shadows actually show
  // (setting envMap on the material itself is what lets envMapIntensity apply; scene.environment ignores it)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0, envMap: scene.environment, envMapIntensity: 0.28 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  worldRoot.add(floor);
  stage.shadowFloor.visible = false; // the real floor mesh takes the shadows here
  const sky = new THREE.Color(0xc5cad1);
  scene.background = sky; scene.fog = new THREE.Fog(sky, 5, 16);
  worldRoot.position.set(0, 0, 0); worldRoot.quaternion.identity(); worldRoot.updateMatrixWorld(true);

  const eye = new THREE.Vector3(0, 1.25, -1.25), look = new THREE.Vector3(0, 0.05, 0.3);
  const want = new THREE.Vector3(), flat = new THREE.Vector3();
  let showroom = false, orbit = 2.45;
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function place() { camera.position.copy(eye); camera.lookAt(look); camera.updateMatrixWorld(true); }
  place();

  return {
    kind: 'sim',
    // Showroom: slow circle around the car for the start screen. Otherwise: follow like a person would.
    setShowroom(on) {
      showroom = on;
      if (!on) { eye.set(0, 1.25, -1.25); look.set(0, 0.05, 0.3); }
    },
    update(dt, carPos) {
      const portrait = window.innerWidth <= window.innerHeight;
      if (showroom) {
        if (!still) orbit += dt * 0.16;
        const aspect = window.innerWidth / window.innerHeight;
        const r = portrait ? 1.3 : Math.max(0.95, 1.42 / aspect); // step back in a narrow window so the whole car stays in view
        eye.set(Math.sin(orbit) * r, 0.4, Math.cos(orbit) * r);
        look.set(0, portrait ? -0.14 : 0.1, 0);
        camera.fov = portrait ? 60 : 40;
        if (!portrait) { // landscape: slide the car to the right so the words have the left side
          const halfWidth = Math.hypot(r, 0.3) * Math.tan(THREE.MathUtils.degToRad(20)) * aspect; // half the view's width at the car (m)
          flat.set(Math.cos(orbit), 0, -Math.sin(orbit)).multiplyScalar(-Math.min(0.3, halfWidth - 0.3)); eye.add(flat); look.add(flat);
        }
      } else {
        camera.fov = portrait ? 62 : 46;
        if (carPos) {
          look.lerp(want.set(carPos.x, 0.05, carPos.z), 1 - Math.exp(-dt * 5));
          flat.set(eye.x - carPos.x, 0, eye.z - carPos.z);
          const d = flat.length() || 1, target = THREE.MathUtils.clamp(d, 1.0, 1.9);
          if (Math.abs(target - d) > 1e-3) { flat.multiplyScalar(target / d); want.set(carPos.x + flat.x, eye.y, carPos.z + flat.z); eye.lerp(want, 1 - Math.exp(-dt * 2.5)); }
        }
      }
      camera.updateProjectionMatrix();
      place();
    },
    floorPoint: (clientX, clientY) => screenToFloor(clientX, clientY, camera.matrixWorld, camera.projectionMatrix, worldRoot),
    // Which way is "away from the player" along the floor at this point?
    awayYaw: (x, z) => Math.atan2(x - eye.x, z - eye.z),
    end() { worldRoot.remove(floor); floor.geometry.dispose(); floor.material.dispose(); tex.dispose(); scene.background = null; scene.fog = null; stage.shadowFloor.visible = true; },
  };
}
