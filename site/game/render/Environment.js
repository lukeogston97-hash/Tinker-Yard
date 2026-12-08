// Sky, sun, ambient light, fog and reflections. Lighting comes from presets in
// config/yard.js ('menu' is golden hour, 'play' is a clear afternoon), and can
// blend smoothly from one to another.
import * as THREE from 'three';
import { smoothstep } from '../core/math.js';

/** @typedef {import('../config/yard.js').LightingPreset} LightingPreset */
/** @typedef {import('../config/quality.js').QualityPreset} QualityPreset */

/** @type {(keyof LightingPreset)[]} */
const COLOUR_KEYS = ['sunColor', 'fillColor', 'skyZenith', 'skyHorizon', 'hemiSky', 'hemiGround', 'fog'];
const ANGLE_KEYS = ['sunAzimuth', 'fillAzimuth'];
const ca = new THREE.Color(), cb = new THREE.Color();

/**
 * A preset part way between two others. Colours blend in linear light.
 * @param {LightingPreset} a @param {LightingPreset} b @param {number} k 0 = a, 1 = b
 * @returns {LightingPreset}
 */
export function mixPresets(a, b, k) {
  const out = /** @type {LightingPreset} */ ({ ...a });
  for (const key of /** @type {(keyof LightingPreset)[]} */ (Object.keys(a))) {
    if (COLOUR_KEYS.includes(key)) out[key] = ca.setHex(a[key]).lerp(cb.setHex(b[key]), k).getHex();
    else if (ANGLE_KEYS.includes(key)) out[key] = a[key] + Math.atan2(Math.sin(b[key] - a[key]), Math.cos(b[key] - a[key])) * k;
    else out[key] = a[key] + (b[key] - a[key]) * k;
  }
  return out;
}

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 sunDir;
uniform float gain;
varying vec3 vDir;
void main() {
  vec3 dir = normalize(vDir);
  float h = clamp(dir.y, 0.0, 1.0);
  vec3 col = mix(horizon, zenith, pow(h, 0.42));
  col = mix(col, horizon * 0.7, smoothstep(0.0, -0.2, dir.y));
  float s = max(dot(dir, sunDir), 0.0);
  col += horizon * pow(s, 8.0) * 1.6 + vec3(1.0, 0.85, 0.6) * pow(s, 60.0) * 3.0;
  col += vec3(1.0, 0.93, 0.78) * smoothstep(0.9993, 0.9996, s) * 30.0;
  gl_FragColor = vec4(col * gain, 1.0);
}`;

/** @param {THREE.Vector3} out @param {number} azimuth @param {number} elevation */
function direction(out, azimuth, elevation) {
  return out.set(Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth)).normalize();
}

export class Environment {
  /** @param {THREE.Scene} scene @param {THREE.WebGLRenderer} renderer */
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.shadowRange = 10;
    this.texel = 0.01;

    this.skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
        sunDir: { value: this.sunDir }, gain: { value: 1 },
      },
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), this.skyMaterial);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    scene.add(this.sky);

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.02;
    scene.add(this.sun, this.sun.target);

    this.fill = new THREE.DirectionalLight(0xffffff, 0);
    scene.add(this.fill);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
    scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, 0.01);

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.skyMaterial));
    /** @type {THREE.WebGLRenderTarget | null} */
    this.envTarget = null;
    /** @type {LightingPreset | null} lighting as it is right now */
    this.state = null;
    /** @type {{ from: LightingPreset, to: LightingPreset, t: number, duration: number, envUpdates: number } | null} */
    this.blend = null;
  }

  /**
   * Changes the lighting, blending over `duration` seconds (0 switches at once).
   * @param {LightingPreset} to @param {number} [duration]
   */
  transition(to, duration = 0) {
    if (!this.state || duration <= 0) {
      this.blend = null;
      this.applyPreset(to);
      return;
    }
    this.blend = { from: this.state, to, t: 0, duration, envUpdates: 0 };
  }

  /** Advances a lighting blend. @param {number} dt */
  update(dt) {
    const b = this.blend;
    if (!b) return;
    b.t = Math.min(1, b.t + dt / b.duration);
    if (b.t >= 1) {
      this.blend = null;
      this.applyPreset(b.to);
      return;
    }
    // reflections are re-rendered a couple of times on the way, not every frame
    const envUpdates = Math.floor(b.t * 3);
    const refreshEnv = envUpdates > b.envUpdates;
    b.envUpdates = envUpdates;
    this.#apply(mixPresets(b.from, b.to, smoothstep(0, 1, b.t)), refreshEnv);
  }

  /** @param {LightingPreset} p */
  applyPreset(p) {
    this.#apply(p, true);
  }

  /** @param {LightingPreset} p @param {boolean} refreshEnv */
  #apply(p, refreshEnv) {
    this.state = p;
    direction(this.sunDir, p.sunAzimuth, p.sunElevation);
    direction(this.fill.position, p.fillAzimuth, p.fillElevation); // a directional light shines from its position to the origin
    this.fill.color.setHex(p.fillColor);
    this.fill.intensity = p.fillIntensity;
    this.fill.visible = p.fillIntensity > 0;
    const u = this.skyMaterial.uniforms;
    u.zenith.value.setHex(p.skyZenith);
    u.horizon.value.setHex(p.skyHorizon);
    u.gain.value = p.skyGain;
    this.sun.color.setHex(p.sunColor);
    this.sun.intensity = p.sunIntensity;
    this.hemi.color.setHex(p.hemiSky);
    this.hemi.groundColor.setHex(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;
    const fog = /** @type {THREE.FogExp2} */ (this.scene.fog);
    fog.color.setHex(p.fog);
    fog.density = p.fogDensity;
    this.renderer.toneMappingExposure = p.exposure;
    this.scene.environmentIntensity = p.envIntensity;
    if (refreshEnv) {
      const previous = this.envTarget;
      this.envTarget = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
      this.scene.environment = this.envTarget.texture;
      previous?.dispose();
    }
  }

  /** @param {QualityPreset} q */
  applyQuality(q) {
    this.sun.castShadow = q.shadows;
    this.shadowRange = q.shadowRange;
    this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    const cam = this.sun.shadow.camera;
    cam.left = -q.shadowRange; cam.right = q.shadowRange; cam.top = q.shadowRange; cam.bottom = -q.shadowRange;
    cam.near = 0.5; cam.far = 80;
    cam.updateProjectionMatrix();
    this.texel = (2 * q.shadowRange) / q.shadowMapSize;
  }

  /**
   * Centres the sun's shadow on what matters (the shed bench, or your buggy).
   * Snapped to shadow texels so shadows do not shimmer as you drive.
   * @param {THREE.Vector3} point
   * @param {number} [range] override the quality's shadow range (e.g. tight in the shed)
   */
  focus(point, range) {
    if (range && range !== this.sun.shadow.camera.right) {
      const cam = this.sun.shadow.camera;
      cam.left = -range; cam.right = range; cam.top = range; cam.bottom = -range;
      cam.updateProjectionMatrix();
      this.texel = (2 * range) / this.sun.shadow.mapSize.x;
    }
    const t = this.texel;
    const x = Math.round(point.x / t) * t, y = Math.round(point.y / t) * t, z = Math.round(point.z / t) * t;
    this.sun.target.position.set(x, y, z);
    this.sun.position.set(x, y, z).addScaledVector(this.sunDir, 40);
    this.sun.target.updateMatrixWorld();
  }

  /** @param {THREE.Vector3} cameraPos keeps the sky centred on the camera */
  follow(cameraPos) {
    this.sky.position.copy(cameraPos);
  }
}
