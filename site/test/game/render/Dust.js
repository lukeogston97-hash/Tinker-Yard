// Dust and grit kicked up by tyres on loose ground, and puffs where things
// thump into it. One point cloud for the whole yard: each speck drifts, swells
// and fades. Which surfaces make dust, and what colour, is in config/surfaces.js.
import * as THREE from 'three';
import { SURFACES } from '../config/surfaces.js';

/**
 * @typedef {import('../sim/Vehicle.js').Vehicle} Vehicle
 * @typedef {import('../sim/PhysicsWorld.js').Impact} Impact
 */

/** Specks per second from one tyre on full dust at full effort. */
const TYRE_RATE = 70;
/** Only tyres this close to the camera bother. */
const RANGE = 30;

const VERTEX = /* glsl */ `
  attribute float size;
  attribute float alpha;
  attribute vec3 tint;
  uniform float scale;
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    vAlpha = alpha;
    vTint = tint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / max(-mv.z, 0.05);
    gl_Position = projectionMatrix * mv;
  }`;

const FRAGMENT = /* glsl */ `
  uniform float light;
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    float a = vAlpha * smoothstep(0.5, 0.08, length(gl_PointCoord - 0.5));
    if (a < 0.004) discard;
    gl_FragColor = vec4(vTint * light, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Dust {
  /** @param {THREE.Object3D} parent @param {number} capacity most specks alive at once (0 turns dust off) */
  constructor(parent, capacity) {
    this.capacity = capacity;
    this.count = 0;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.tint = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.age = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.from = new Float32Array(capacity);
    this.to = new Float32Array(capacity);
    this.peak = new Float32Array(capacity);
    /** @type {Map<string, number>} part-specks owed to each tyre, so low rates still emit */
    this.owed = new Map();
    this.color = new THREE.Color();
    this.rate = TYRE_RATE * Math.min(1, capacity / 800);

    const geometry = new THREE.BufferGeometry();
    const attr = (/** @type {Float32Array} */ array, /** @type {number} */ size) => new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', attr(this.pos, 3));
    geometry.setAttribute('tint', attr(this.tint, 3));
    geometry.setAttribute('size', attr(this.size, 1));
    geometry.setAttribute('alpha', attr(this.alpha, 1));
    geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 600 }, light: { value: 0.92 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.name = 'dust';
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.points.userData.noBatch = true;
    const buffer = new THREE.Vector2();
    // Specks are sized in metres: pixels per metre at one metre away, for whatever is being drawn into.
    this.points.onBeforeRender = (renderer, _scene, camera) => {
      const target = renderer.getRenderTarget();
      const height = target ? target.height : renderer.getDrawingBufferSize(buffer).y;
      const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 50;
      this.material.uniforms.scale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    };
    this.points.visible = capacity > 0;
    parent.add(this.points);
  }

  /**
   * Tyres on dusty ground throw specks: more when fast, sliding or spinning up.
   * @param {Iterable<Vehicle>} vehicles @param {number} dt @param {THREE.Vector3} near the camera
   */
  fromTyres(vehicles, dt, near) {
    if (!this.capacity || dt <= 0) return;
    for (const v of vehicles) {
      const c = v.curr;
      if (Math.hypot(c[0] - near.x, c[2] - near.z) > RANGE) continue;
      const speed = Math.abs(v.speed), slide = Math.abs(v.slide);
      const launch = v.driverId !== null && Math.abs(v.controls.throttle) > 0.4 && speed < 2.5 ? Math.abs(v.controls.throttle) * 0.7 : 0;
      const effort = Math.min(1.6, Math.max(0, (speed - 1.2) / 7) + Math.max(0, (slide - 0.4) / 2) + launch);
      if (effort <= 0.01) continue;
      const vel = v.body.linvel();
      for (let i = 0; i < v.wheels.length; i++) {
        const w = v.wheels[i];
        const dust = w.contact ? SURFACES[w.surface]?.dust : undefined;
        if (!dust) continue;
        const key = `${v.id}:${i}`;
        let owed = (this.owed.get(key) ?? 0) + this.rate * dust.amount * effort * dt;
        this.color.setHex(dust.color);
        for (; owed >= 1; owed--) {
          this.#emit(
            w.point.x + rand(0.03), w.point.y + 0.012, w.point.z + rand(0.03),
            vel.x * 0.22 + rand(0.35), 0.25 + Math.random() * 0.6, vel.z * 0.22 + rand(0.35),
            0.035 + Math.random() * 0.03, 0.22 + Math.random() * 0.22, 0.8 + Math.random() * 0.9,
            (0.28 + Math.random() * 0.22) * Math.min(1, 0.45 + dust.amount * 0.55),
          );
        }
        this.owed.set(key, owed);
      }
    }
  }

  /** A puff where something thumps into dusty ground. @param {Impact} impact */
  fromImpact(impact) {
    if (!this.capacity || impact.impulse < 0.8) return;
    const dust = SURFACES[impact.surfaceA]?.dust ?? SURFACES[impact.surfaceB]?.dust;
    if (!dust) return;
    this.color.setHex(dust.color);
    const n = Math.min(28, Math.round(impact.impulse * 3 * dust.amount));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 0.9;
      this.#emit(
        impact.x, impact.y + 0.02, impact.z,
        Math.cos(a) * r, 0.4 + Math.random() * 1.1, Math.sin(a) * r,
        0.05, 0.3 + Math.random() * 0.25, 0.9 + Math.random() * 0.8, 0.35 + Math.random() * 0.2,
      );
    }
  }

  /** Moves, swells and fades every speck. @param {number} dt */
  update(dt) {
    if (!this.capacity) return;
    const drag = Math.exp(-2.6 * dt);
    let n = this.count;
    for (let i = 0; i < n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this.#move(--n, i); // last live speck takes this slot
        i--;
        continue;
      }
      const k = i * 3;
      this.vel[k] *= drag;
      this.vel[k + 1] = this.vel[k + 1] * drag + 0.12 * dt; // dust hangs and drifts up a little
      this.vel[k + 2] *= drag;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      const t = this.age[i] / this.life[i];
      this.size[i] = this.from[i] + (this.to[i] - this.from[i]) * Math.sqrt(t);
      this.alpha[i] = this.peak[i] * Math.min(1, this.age[i] / 0.06) * (1 - t) * (1 - t);
    }
    this.count = n;
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const name of ['position', 'tint', 'size', 'alpha']) {
      const attribute = /** @type {THREE.BufferAttribute} */ (g.getAttribute(name));
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, n * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  /**
   * @param {number} x @param {number} y @param {number} z @param {number} vx @param {number} vy @param {number} vz
   * @param {number} from size at birth, metres @param {number} to size at death @param {number} life seconds @param {number} peak opacity
   */
  #emit(x, y, z, vx, vy, vz, from, to, life, peak) {
    if (this.count >= this.capacity) return;
    const i = this.count++, k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.tint[k] = this.color.r; this.tint[k + 1] = this.color.g; this.tint[k + 2] = this.color.b;
    this.age[i] = 0;
    this.life[i] = life;
    this.from[i] = from;
    this.to[i] = to;
    this.peak[i] = peak;
    this.size[i] = from;
    this.alpha[i] = 0;
  }

  /** @param {number} from @param {number} to */
  #move(from, to) {
    if (from === to) return;
    for (const a of [this.pos, this.vel, this.tint]) {
      a[to * 3] = a[from * 3]; a[to * 3 + 1] = a[from * 3 + 1]; a[to * 3 + 2] = a[from * 3 + 2];
    }
    for (const a of [this.size, this.alpha, this.age, this.life, this.from, this.to, this.peak]) a[to] = a[from];
  }
}

/** @param {number} spread */
const rand = (spread) => (Math.random() * 2 - 1) * spread;
