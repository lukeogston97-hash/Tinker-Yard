// The WebGL renderer and its post-processing chain, sized to the window and
// rebuilt whenever the graphics quality changes.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/** @typedef {import('../config/quality.js').QualityPreset} QualityPreset */

/** Vignette, film grain and a gentle warm-highlights / cool-shadows grade. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2(1, 1) }, vignette: { value: 0.45 }, time: { value: 0 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 resolution; uniform float vignette; uniform float time; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(c.rgb, c.rgb * vec3(0.94, 1.0, 1.06), (1.0 - smoothstep(0.0, 0.45, l)) * 0.5);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.04, 1.0, 0.94), smoothstep(0.55, 1.0, l) * 0.4);
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.9);
      c.rgb *= mix(1.0 - vignette, 1.0, smoothstep(0.85, 0.2, length(d)));
      c.rgb += (hash(vUv * resolution + time) - 0.5) * 0.025;
      gl_FragColor = c;
    }`,
};

export class Graphics {
  /** @param {HTMLElement} container */
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false; // count every draw in a frame, post passes included
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'game-canvas';
    container.appendChild(this.canvas);
    /** @type {QualityPreset | null} */
    this.quality = null;
    /** @type {EffectComposer | null} */
    this.composer = null;
    /** @type {BokehPass | null} */
    this.dof = null;
    /** @type {ShaderPass | null} */
    this.grade = null;
    /** @type {THREE.Scene | null} */
    this.scene = null;
    /** @type {THREE.PerspectiveCamera | null} */
    this.camera = null;
    this.dofWanted = false;
    this.dofFocus = 1.25;
    this.time = 0;
    /** Share of the preset's resolution in use; drops while frames are slow (see #adapt). */
    this.scale = 1;
    this.frameTime = 1 / 60;
    this.settle = 3; // seconds before judging the frame rate (shaders compiling, textures uploading)
    /** Automated browsers (tests, screenshots) keep full resolution. */
    this.adaptive = !navigator.webdriver;
    window.addEventListener('resize', () => this.resize());
  }

  /** @param {THREE.Scene} scene @param {THREE.PerspectiveCamera} camera @param {QualityPreset} quality */
  setup(scene, camera, quality) {
    this.scene = scene;
    this.camera = camera;
    this.setQuality(quality);
  }

  /** @param {QualityPreset} quality */
  setQuality(quality) {
    this.quality = quality;
    this.renderer.shadowMap.enabled = quality.shadows;
    this.scale = 1;
    this.settle = 3;
    this.renderer.setPixelRatio(this.#pixelRatio());
    this.#buildComposer();
    this.resize();
  }

  #pixelRatio() {
    const cap = this.quality?.pixelRatioCap ?? 1;
    return Math.min(window.devicePixelRatio || 1, cap) * this.scale;
  }

  /**
   * Keeps the game smooth on slower devices: renders fewer pixels while the
   * frame rate is low, and more again when there's headroom.
   * @param {number} dt
   */
  #adapt(dt) {
    if (!this.adaptive || dt <= 0) return;
    if (dt >= 0.1) return; // a stall (tab switch, loading), not the steady rate
    this.frameTime += (dt - this.frameTime) * 0.04;
    this.settle -= dt;
    if (this.settle > 0) return;
    const fps = 1 / this.frameTime;
    let next = this.scale;
    if (fps < 47) next = Math.max(0.6, this.scale - 0.1);
    else if (fps > 57 && this.scale < 1) next = Math.min(1, this.scale + 0.1);
    if (next === this.scale) return;
    this.scale = next;
    this.settle = 2.5;
    this.renderer.setPixelRatio(this.#pixelRatio());
    this.resize();
  }

  /** Depth of field is for the menu shot only. @param {boolean} on @param {number} [focus] metres */
  setDepthOfField(on, focus) {
    this.dofWanted = on;
    if (focus) this.dofFocus = focus;
    if (this.dof) {
      this.dof.enabled = on;
      /** @type {any} */ (this.dof.uniforms).focus.value = this.dofFocus;
    }
  }

  #buildComposer() {
    this.composer?.dispose();
    this.composer = null;
    this.dof = null;
    this.grade = null;
    const q = this.quality, scene = this.scene, camera = this.camera;
    if (!q || !scene || !camera) return;
    if (!q.bloom && !q.ao && !q.dof) return; // Low: straight to screen, cheapest path
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.antialias ? 4 : 0 });
    const composer = new EffectComposer(this.renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    if (q.ao) {
      const ao = new GTAOPass(scene, camera, size.x, size.y);
      ao.updateGtaoMaterial({ radius: 0.12, distanceExponent: 1.4, thickness: 0.8, scale: 1.0, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
      ao.blendIntensity = 0.9;
      composer.addPass(ao);
    }
    if (q.dof) {
      this.dof = new BokehPass(scene, camera, { focus: this.dofFocus, aperture: 0.012, maxblur: 0.02 });
      this.dof.enabled = this.dofWanted;
      composer.addPass(this.dof);
    }
    if (q.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.18, 0.55, 0.92));
    composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    composer.addPass(this.grade);
    this.composer = composer;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    if (this.grade) {
      const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      /** @type {any} */ (this.grade.uniforms).resolution.value.set(s.x, s.y);
    }
  }

  /** @param {number} dt */
  render(dt) {
    if (!this.scene || !this.camera) return;
    this.#adapt(dt);
    this.renderer.info.reset();
    this.time += dt;
    if (this.grade) /** @type {any} */ (this.grade.uniforms).time.value = this.time % 100;
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  get info() {
    return this.renderer.info.render;
  }
}
