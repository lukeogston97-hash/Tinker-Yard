// Renderer, scene, lighting and the "world root": the group that holds everything in game space.
// In AR the world root is pinned to the real floor; in the practice room it just sits at the origin.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);
  renderer.xr.enabled = true;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(60, 1, 0.02, 40);
  const worldRoot = new THREE.Group();
  scene.add(worldRoot);

  // One soft overhead light for shadows. It follows the car so a small shadow map stays sharp.
  const sun = new THREE.DirectionalLight(0xffffff, 2.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 3.5;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.002;
  const sc = sun.shadow.camera; sc.left = -0.9; sc.right = 0.9; sc.top = 0.9; sc.bottom = -0.9; sc.near = 0.3; sc.far = 5;
  worldRoot.add(sun, sun.target);
  const sunOffset = new THREE.Vector3(0.45, 2.4, -0.55);

  // Invisible floor that only shows shadows. In AR this is what makes the car look planted.
  const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.36 }));
  shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.position.y = 0.0006; shadowFloor.receiveShadow = true;
  worldRoot.add(shadowFloor);

  function aimSun(target) {
    sun.target.position.copy(target);
    sun.position.copy(target).add(sunOffset);
  }
  aimSun(new THREE.Vector3());

  function resize() {
    if (renderer.xr.isPresenting) return; // the AR session owns the framebuffer size
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  return { renderer, scene, camera, worldRoot, sun, shadowFloor, aimSun, resize };
}
