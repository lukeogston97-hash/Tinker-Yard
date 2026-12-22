// The camera: from above at a fixed angle, never turning. It sits close when the car is
// crawling and pulls back as the car goes faster, so one camera suits every vehicle.
// North (world -Z) is always up the screen, east (+X) is always to the right.
import * as THREE from 'three';

export const CAMERA = {
  tilt: 56, // degrees above the horizon that the camera looks down from (90 would be straight down)
  fov: 30, // a long lens: little distortion, so the yard reads almost like a map
  across: 2.0, // metres of ground across the screen when standing still, on a tall screen
  down: 2.6, // metres of ground from top to bottom at the car when standing still, on a wide screen
  acrossPerSpeed: 0.5, // extra metres across for each m/s
  downPerSpeed: 0.6,
  lead: 0.45, // seconds of travel the view looks ahead of the car
  follow: 5.0, // how quickly the view catches up (per second)
  zoom: 1.4, // how quickly it zooms (per second)
};

export function createCameraRig(settings = CAMERA) {
  const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.5, 140);
  const target = new THREE.Vector3();
  const want = new THREE.Vector3();
  const tilt = THREE.MathUtils.degToRad(settings.tilt);
  const back = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt)); // from the target to the camera
  let span = 0; // metres of ground top to bottom, measured square to the view
  let fixed = null;

  const spanFor = (speed) => Math.max(settings.down + settings.downPerSpeed * speed, (settings.across + settings.acrossPerSpeed * speed) / camera.aspect);

  function place() {
    const dist = span / (2 * Math.tan(THREE.MathUtils.degToRad(settings.fov) / 2));
    camera.position.copy(target).addScaledVector(back, dist);
    camera.lookAt(target);
  }

  // car: { x, z }, velocity: { x, z } in m/s.
  function update(dt, car, velocity) {
    if (fixed) { target.set(fixed.x, 0, fixed.z); span = fixed.span; place(); return; }
    const speed = Math.hypot(velocity.x, velocity.z);
    const wantSpan = spanFor(speed);
    const lead = Math.min(settings.lead, (0.3 * wantSpan) / Math.max(speed, 1e-3));
    want.set(car.x + velocity.x * lead, 0, car.z + velocity.z * lead);
    if (span === 0) { span = wantSpan; target.copy(want); }
    target.lerp(want, 1 - Math.exp(-settings.follow * dt));
    span += (wantSpan - span) * (1 - Math.exp(-settings.zoom * dt));
    place();
  }

  // Hold the camera on one spot (for screenshots): fix({ x, z, span }), or fix(null) to follow again.
  function fix(f) { fixed = f; }

  return { camera, target, update, fix, get span() { return span; } };
}
