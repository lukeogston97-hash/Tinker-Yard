// Moves the camera: the menu shot in the shed, chase and bumper cams behind
// your buggy, and smooth flights between them.
import * as THREE from 'three';
import { damp, clamp } from '../core/math.js';

/**
 * @typedef {'menu' | 'chase' | 'far' | 'bumper'} CameraMode
 * @typedef {(from: THREE.Vector3, dir: THREE.Vector3, distance: number) => number | null} RayCaster
 */

/** Distances in metres, field of view in degrees. */
const RIGS = {
  chase: { distance: 1.05, height: 0.42, look: 0.25, fov: 58 },
  far: { distance: 2.3, height: 1.0, look: 0.35, fov: 55 },
  bumper: { distance: 0, height: 0, look: 1, fov: 74 },
  menu: { distance: 0, height: 0, look: 0, fov: 28 },
};

const ease = (/** @type {number} */ t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** @type {THREE.Vector3[]} */
const scratch = [];

/**
 * Point on a Bezier curve (de Casteljau), for any number of control points.
 * @param {THREE.Vector3[]} points @param {number} t @param {THREE.Vector3} out
 */
function bezier(points, t, out) {
  while (scratch.length < points.length) scratch.push(new THREE.Vector3());
  for (let i = 0; i < points.length; i++) scratch[i].copy(points[i]);
  for (let n = points.length - 1; n > 0; n--) for (let i = 0; i < n; i++) scratch[i].lerp(scratch[i + 1], t);
  return out.copy(scratch[0]);
}

export class CameraRig {
  /** @param {THREE.PerspectiveCamera} camera @param {RayCaster} castRay */
  constructor(camera, castRay) {
    this.camera = camera;
    this.castRay = castRay;
    /** @type {CameraMode} */
    this.mode = 'menu';
    /** @type {THREE.Object3D | null} */
    this.target = null;
    this.menuPos = new THREE.Vector3();
    this.menuLook = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.heading = new THREE.Vector3(1, 0, 0);
    this.fov = RIGS.menu.fov;
    this.time = 0;
    /** 0..1, how hard the camera is shaking (dies away by itself) */
    this.shakeAmount = 0;
    this.shakeOffset = new THREE.Vector3();
    /** @type {{ active: boolean, t: number, duration: number, fromPos: THREE.Vector3, fromLook: THREE.Vector3, fromFov: number, path: THREE.Vector3[] }} */
    this.flight = { active: false, t: 0, duration: 1, fromPos: new THREE.Vector3(), fromLook: new THREE.Vector3(), fromFov: 50, path: [] };
    this.tmp = { desired: new THREE.Vector3(), lookAt: new THREE.Vector3(), fwd: new THREE.Vector3(), dir: new THREE.Vector3(), origin: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
  }

  /** @param {THREE.Vector3} pos @param {THREE.Vector3} look */
  setMenuShot(pos, look) {
    this.menuPos.copy(pos);
    this.menuLook.copy(look);
  }

  /**
   * @param {number} [duration] seconds to fly there, 0 to cut
   * @param {THREE.Vector3[]} [via] points the flight bends through (e.g. in through a door)
   */
  showMenu(duration = 0, via = []) {
    this.#beginFlight(duration, via);
    this.mode = 'menu';
    this.target = null;
    if (!duration) this.#snap();
  }

  /**
   * @param {THREE.Object3D} target the vehicle to follow
   * @param {CameraMode} mode
   * @param {number} [duration] seconds to fly there, 0 to cut
   * @param {THREE.Vector3[]} [via] points the flight bends through (e.g. out of a door)
   */
  follow(target, mode, duration = 0.8, via = []) {
    this.#beginFlight(duration, via);
    this.target = target;
    this.mode = mode === 'menu' ? 'chase' : mode;
    this.heading.set(1, 0, 0).applyQuaternion(target.quaternion).setY(0).normalize();
    if (!duration) this.#snap();
  }

  /** A jolt from a crash. @param {number} amount 0..1 */
  shake(amount) {
    if (this.mode === 'menu') return;
    this.shakeAmount = Math.min(1, Math.max(this.shakeAmount, amount));
  }

  /** True while flying between shots. */
  get moving() {
    return this.flight.active;
  }

  /** @param {CameraMode} mode */
  setMode(mode) {
    if (mode === this.mode || mode === 'menu' || !this.target) return;
    this.#beginFlight(0.35);
    this.mode = mode;
  }

  /** @param {number} duration @param {THREE.Vector3[]} [via] */
  #beginFlight(duration, via = []) {
    const f = this.flight;
    f.active = duration > 0;
    f.t = 0;
    f.duration = duration;
    // start, any waypoints, then wherever the shot wants to be (this.pos moves as the target does)
    f.path = via.length ? [f.fromPos, ...via.map((v) => v.clone()), this.pos] : [];
    f.fromPos.copy(this.camera.position);
    f.fromLook.copy(this.look);
    f.fromFov = this.camera.fov;
  }

  #snap() {
    this.#compute(1 / 60, true);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }

  /** @param {number} dt */
  update(dt) {
    this.time += dt;
    this.#compute(dt, false);
    const f = this.flight;
    let pos = this.pos, look = this.look, fov = this.fov;
    if (f.active) {
      f.t = Math.min(1, f.t + dt / f.duration);
      const k = ease(f.t);
      pos = f.path.length ? bezier(f.path, k, this.tmp.desired) : this.tmp.desired.copy(f.fromPos).lerp(this.pos, k);
      look = this.tmp.lookAt.copy(f.fromLook).lerp(this.look, k);
      fov = f.fromFov + (this.fov - f.fromFov) * k;
      if (f.t >= 1) f.active = false;
    }
    this.camera.position.copy(pos);
    if (this.shakeAmount > 0.002) {
      // a few out-of-step wobbles read as a jolt rather than a vibration
      const t = this.time * 38, k = this.shakeAmount * this.shakeAmount * 0.035;
      this.shakeOffset.set(Math.sin(t * 1.13) + Math.sin(t * 2.71) * 0.4, Math.sin(t * 1.57 + 1.1), Math.sin(t * 0.97 + 2.3) + Math.sin(t * 2.19) * 0.4).multiplyScalar(k);
      this.camera.position.add(this.shakeOffset);
      this.shakeAmount *= Math.exp(-7 * dt);
    } else {
      this.shakeAmount = 0;
    }
    this.camera.lookAt(look);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Works out where the camera wants to be this frame. @param {number} dt @param {boolean} instant */
  #compute(dt, instant) {
    const rig = RIGS[this.mode];
    this.fov = rig.fov;
    if (this.mode === 'menu' || !this.target) {
      const s = this.time;
      this.pos.copy(this.menuPos).add(this.tmp.dir.set(Math.sin(s * 0.13) * 0.025, Math.sin(s * 0.17) * 0.012, Math.cos(s * 0.11) * 0.018));
      this.look.copy(this.menuLook);
      return;
    }
    const car = this.target;
    const carPos = car.position;
    const fwd = this.tmp.fwd.set(1, 0, 0).applyQuaternion(car.quaternion);
    if (this.mode === 'bumper') {
      this.pos.copy(carPos).add(this.tmp.dir.set(0.02, 0.1, 0).applyQuaternion(car.quaternion));
      this.look.copy(this.pos).addScaledVector(fwd, 1).add(this.tmp.dir.set(0, -0.03, 0));
      return;
    }
    // chase: trail behind the smoothed flat heading so turns feel weighted
    const flat = this.tmp.dir.copy(fwd).setY(0);
    if (flat.lengthSq() > 1e-4) {
      flat.normalize();
      if (instant) this.heading.copy(flat);
      else {
        const k = 1 - Math.exp(-4.5 * dt);
        this.heading.lerp(flat, k).normalize();
      }
    }
    const desired = this.tmp.desired.copy(carPos).addScaledVector(this.heading, -rig.distance).addScaledVector(this.tmp.up, rig.height);
    // keep the camera out of walls and fences
    const toCam = this.tmp.lookAt.subVectors(desired, carPos);
    const dist = toCam.length();
    const origin = this.tmp.origin.copy(carPos).addScaledVector(this.tmp.up, 0.08);
    const hit = this.castRay(origin, toCam.normalize(), dist + 0.05);
    if (hit !== null) desired.copy(origin).addScaledVector(toCam, clamp(hit - 0.08, 0.15, dist));
    if (instant) this.pos.copy(desired);
    else {
      this.pos.x = damp(this.pos.x, desired.x, 9, dt);
      this.pos.y = damp(this.pos.y, desired.y, 9, dt);
      this.pos.z = damp(this.pos.z, desired.z, 9, dt);
    }
    const lookTarget = this.tmp.lookAt.copy(carPos).addScaledVector(this.heading, rig.look).addScaledVector(this.tmp.up, 0.05);
    if (instant) this.look.copy(lookTarget);
    else this.look.lerp(lookTarget, 1 - Math.exp(-14 * dt));
  }
}
