// Renderer, lights, shadows and the ground. Everything here takes its colours from a look
// (config/looks.js), so switching look is one call to applyLook.
import * as THREE from 'three';

const GRID_TILE = 5; // metres covered by one repeat of the ground texture
const GRID_PX = 1024;

// White, with a thin line every metre and a slightly heavier one every five.
// The ground's own colour multiplies it, so lines are simply "a bit darker than the ground".
function gridTexture(strength) {
  const c = document.createElement('canvas');
  c.width = c.height = GRID_PX;
  const g = c.getContext('2d');
  const base = strength >= 0 ? 255 : Math.round(255 / (1 - strength)); // lighter lines: darken the field instead
  g.fillStyle = `rgb(${base},${base},${base})`;
  g.fillRect(0, 0, GRID_PX, GRID_PX);
  const line = (v) => { const k = strength >= 0 ? Math.round(255 * (1 - strength * v)) : 255; return `rgb(${k},${k},${k})`; };
  const step = GRID_PX / GRID_TILE;
  for (let i = 0; i < GRID_TILE; i++) {
    const major = i === 0, w = major ? 2.4 : 1.4, p = i * step;
    g.fillStyle = line(major ? 1.6 : 1);
    g.fillRect(p - w / 2, 0, w, GRID_PX); g.fillRect(0, p - w / 2, GRID_PX, w);
    if (major) { g.fillRect(GRID_PX - w / 2, 0, w, GRID_PX); g.fillRect(0, GRID_PX - w / 2, GRID_PX, w); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const small = Math.min(window.innerWidth, window.innerHeight) < 600; // a phone
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps flat colours true instead of washing them out
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 16, 46);
  const world = new THREE.Group();
  scene.add(world);

  const sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1536 : 2048, small ? 1536 : 2048);
  sun.shadow.radius = 1.6;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.006;
  const sc = sun.shadow.camera;
  sc.near = 1; sc.far = 30;
  scene.add(sun, sun.target);
  const sunFrom = new THREE.Vector3(-3, 7, -2.5);
  let shadowHalf = 0;

  // The ground: one big sheet. The texture repeats every five metres.
  const SIZE = 400;
  const groundMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  world.add(ground);

  function applyLook(look) {
    const haze = new THREE.Color(look.haze);
    scene.background = haze;
    scene.fog.color.copy(haze);
    groundMat.map?.dispose();
    groundMat.map = gridTexture(look.grid);
    groundMat.map.repeat.set(SIZE / GRID_TILE, SIZE / GRID_TILE);
    groundMat.color.set(look.ground);
    groundMat.needsUpdate = true;
    sun.color.set(look.sun.colour); sun.intensity = look.sun.strength;
    sunFrom.fromArray(look.sun.from);
    sky.color.set(look.sky.top); sky.groundColor.set(look.sky.bottom); sky.intensity = look.sky.strength;
  }

  // Keep the shadow area on whatever is in view. `reach` is how far from the target things are drawn.
  const snapped = new THREE.Vector3();
  function aim(target, reach) {
    const half = Math.min(14, Math.max(2.5, reach));
    if (Math.abs(half - shadowHalf) > 0.25) {
      shadowHalf = half;
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      sc.updateProjectionMatrix();
    }
    // move in whole shadow-map steps, so shadow edges do not shimmer as the car moves
    const texel = (2 * shadowHalf) / sun.shadow.mapSize.x * 4;
    snapped.set(Math.round(target.x / texel) * texel, 0, Math.round(target.z / texel) * texel);
    sun.target.position.copy(snapped);
    sun.position.copy(snapped).addScaledVector(sunFrom.clone().normalize(), 14);
  }

  function resize(camera) {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  return { renderer, scene, world, sun, applyLook, aim, resize };
}
