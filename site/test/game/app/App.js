// The game client. Builds every part behind the loading screen, then runs the
// frame loop and moves between three states: the main menu, driving, and the
// in-game menu. Each part lives in its own module; this file only connects them.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Settings } from '../core/Settings.js';
import { isTouchDevice, recommendedQuality } from '../core/device.js';
import { playerId, hasUnseenNews, markNewsSeen } from '../core/identity.js';
import { GAME } from '../config/game.js';
import { KEY_BINDINGS } from '../config/controls.js';
import { QUALITY_PRESETS, resolveQuality } from '../config/quality.js';
import { YARD } from '../config/yard.js';
import { VEHICLE_TYPES, LIVERIES } from '../config/vehicles.js';
import { Simulation } from '../sim/Simulation.js';
import { NO_CONTROLS } from '../sim/Vehicle.js';
import { LocalSession } from '../session/LocalSession.js';
import { Graphics } from '../render/Graphics.js';
import { Materials } from '../render/materials.js';
import { setAnisotropy } from '../render/textures.js';
import { WorldView } from '../render/WorldView.js';
import { CameraRig } from '../render/CameraRig.js';
import { Input } from '../input/Input.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { h } from '../ui/dom.js';
import { Menu } from '../ui/Menu.js';
import { Hud } from '../ui/Hud.js';
import { SettingsPanel, ControlsPanel, WhatsNewPanel, FeedbackPanel } from '../ui/panels.js';
import { VERSION, channelFor } from '../version.js';

/**
 * @typedef {'menu' | 'playing' | 'paused'} AppState
 * @typedef {import('../ui/Loading.js').Loading} Loading
 * @typedef {import('../session/Session.js').Session} Session
 * @typedef {import('../sim/Vehicle.js').Vehicle} Vehicle
 * @typedef {import('../sim/Vehicle.js').Controls} Controls
 * @typedef {import('../config/controls.js').ActionKey} ActionKey
 * @typedef {import('../config/game.js').DriveCamera} DriveCamera
 * @typedef {import('../sim/PhysicsWorld.js').Impact} Impact
 */

const CAMERA_NAMES = { chase: 'Chase', far: 'Far', bumper: 'Bumper' };

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

/**
 * Everything the game is made of, built before the menu opens.
 * @typedef {{
 *   root: HTMLElement, settings: Settings, touch: boolean, recommended: 'low' | 'medium' | 'high',
 *   detail: 'low' | 'medium' | 'high', world: Simulation, session: Session, graphics: Graphics,
 *   scene: THREE.Scene, camera: THREE.PerspectiveCamera, view: WorldView, rig: CameraRig,
 * }} Parts
 */

export class App {
  /**
   * Builds the game behind the loading screen, step by step, then opens the main menu.
   * @param {HTMLElement} root
   * @param {Loading} loading
   */
  static async start(root, loading) {
    loading.set('Starting the physics', 0.15);
    await RAPIER.init();
    const settings = new Settings();
    const touch = isTouchDevice();
    const recommended = recommendedQuality();
    /** Model and texture detail are picked once per load; everything else changes live. */
    const detail = resolveQuality(settings.get('quality'), recommended);
    const quality = QUALITY_PRESETS[detail];

    loading.set('Building the yard', 0.3);
    await nextFrame();
    const world = new Simulation(RAPIER, YARD);
    /** @type {Session} the yard on this device. Stage 2 swaps in an OnlineSession here. */
    const session = new LocalSession(world, playerId());
    await session.start();

    loading.set('Opening the shed', 0.5);
    await nextFrame();
    const graphics = new Graphics(root);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, window.innerWidth / window.innerHeight, 0.02, 600);
    setAnisotropy(Math.min(quality.anisotropy, graphics.renderer.capabilities.getMaxAnisotropy()));
    const view = new WorldView(world, scene, graphics.renderer, new Materials(quality.textureSize), detail);
    view.env.applyQuality(quality);
    view.env.transition(world.yard.lighting.menu);
    graphics.setup(scene, camera, quality);
    const rig = new CameraRig(camera, (from, dir, distance) => world.physics.castRay(from, dir, distance, undefined, true));

    loading.set('Laying out the bench', 0.7);
    await nextFrame();
    const app = new App({ root, settings, touch, recommended, detail, world, session, graphics, scene, camera, view, rig });

    loading.set('Warming up', 0.85);
    await nextFrame();
    await app.#warmUp();
    await loading.done();
    app.menu.show();
    return app;
  }

  /** @param {Parts} parts */
  constructor(parts) {
    this.root = parts.root;
    this.settings = parts.settings;
    this.touch = parts.touch;
    this.recommended = parts.recommended;
    this.detail = parts.detail;
    this.quality = QUALITY_PRESETS[parts.detail];
    this.world = parts.world;
    this.session = parts.session;
    this.graphics = parts.graphics;
    this.scene = parts.scene;
    this.camera = parts.camera;
    this.view = parts.view;
    this.rig = parts.rig;
    /** @type {AppState} */
    this.state = 'menu';
    this.flipHinted = false;
    this.motorOn = false;
    this.lastFrame = 0;
    document.body.classList.toggle('is-touch', this.touch);

    this.menuShot = this.view.menuShot();
    this.rig.setMenuShot(this.menuShot.camera, this.menuShot.target);
    this.rig.showMenu(0);
    this.graphics.setDepthOfField(true, this.menuShot.camera.distanceTo(this.menuShot.subject));

    this.ui = h('div', { class: 'ui' });
    this.root.appendChild(this.ui);
    this.input = new Input(this.ui, this.touch);
    this.audio = new AudioEngine();
    this.audio.setVolume(this.settings.get('volume'));
    this.motor = this.audio.createMotor();
    this.tyres = this.audio.createTyres();
    this.right = new THREE.Vector3();
    this.menu = new Menu(this.ui, {
      onPlay: () => this.play(),
      onSettings: () => this.panels.settings.open(),
      onWhatsNew: () => this.#openWhatsNew(),
      onFeedback: () => this.panels.feedback.open(),
    }, {
      version: VERSION,
      channel: channelFor(location.pathname),
      yardName: this.world.yard.name,
      live: this.session.live,
      hasNews: hasUnseenNews(VERSION),
    });
    this.hud = new Hud(this.ui, {
      touch: this.touch,
      onResume: () => this.resume(),
      onControls: () => this.panels.controls.open(),
      onSettings: () => this.panels.settings.open(),
      onMainMenu: () => this.toMenu(),
    });
    this.hud.setFpsVisible(this.settings.get('showFps'));
    this.panels = {
      settings: new SettingsPanel(this.ui, this.settings, () => this.recommended),
      controls: new ControlsPanel(this.ui, this.touch),
      whatsNew: new WhatsNewPanel(this.ui),
      feedback: new FeedbackPanel(this.ui, () => ({
        version: VERSION,
        channel: channelFor(location.pathname),
        device: this.touch ? 'touch' : 'desktop',
        quality: resolveQuality(this.settings.get('quality'), this.recommended),
        screen: `${window.screen.width}x${window.screen.height}`,
        player: playerId(),
      })),
    };
    this.#wire();
  }

  /** Compiles shaders and draws the first frame while the loading screen is still up. */
  async #warmUp() {
    const renderer = this.graphics.renderer;
    if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(this.scene, this.camera);
    else renderer.compile(this.scene, this.camera);
    this.lastFrame = performance.now();
    this.#tick(0);
    await nextFrame();
    requestAnimationFrame(this.#frame);
  }

  #wire() {
    this.input.on('action', (action) => this.#onAction(action));
    this.world.on('impact', (impact) => this.#onImpact(impact));
    this.settings.on('change', ({ key, value }) => {
      if (key === 'quality') this.#applyQuality();
      else if (key === 'volume') this.audio.setVolume(value);
      else if (key === 'showFps') this.hud.setFpsVisible(value);
      else if (key === 'camera' && this.state !== 'menu') this.rig.setMode(value);
    });
    window.addEventListener('keydown', (e) => {
      // Esc or P closes the in-game menu. Presses already handled elsewhere are marked defaultPrevented.
      if (e.defaultPrevented || e.repeat || this.state !== 'paused') return;
      if (KEY_BINDINGS.pause.includes(e.code)) {
        e.preventDefault();
        this.resume();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
      this.audio.setPaused(document.hidden);
    });
    this.ui.addEventListener('contextmenu', (e) => e.preventDefault());
    this.graphics.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // States --------------------------------------------------------------------

  /** Main menu -> driving: into a free buggy, camera out of the shed. */
  play() {
    if (this.state !== 'menu') return;
    this.audio.unlock();
    if (this.touch) this.#goFullscreen();
    for (const panel of Object.values(this.panels)) panel.close();
    const vehicle = this.session.join();
    this.state = 'playing';
    this.menu.hide();
    this.hud.show(this.#vehicleName(vehicle));
    this.#followVehicle(vehicle, GAME.transitions.menuToPlay, this.menuShot.exit);
    this.view.env.transition(this.world.yard.lighting.play, GAME.transitions.lighting);
    this.input.setActive(true);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.setActive(false);
    this.session.setControls(NO_CONTROLS);
    this.hud.showPause(true);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.hud.showPause(false);
    this.input.setActive(true);
  }

  /** Back to the shed. Your buggy stays parked where you left it. */
  toMenu() {
    if (this.state === 'menu') return;
    this.state = 'menu';
    for (const panel of Object.values(this.panels)) panel.close();
    this.input.setActive(false);
    this.session.leave();
    this.hud.hide();
    this.rig.showMenu(GAME.transitions.playToMenu, [...this.menuShot.exit].reverse());
    this.view.env.transition(this.world.yard.lighting.menu, GAME.transitions.lighting);
    this.menu.show();
  }

  // Driving -------------------------------------------------------------------

  /** @param {ActionKey} action */
  #onAction(action) {
    if (this.state !== 'playing') return;
    if (action === 'switchVehicle') this.#switchVehicle();
    else if (action === 'camera') this.#cycleCamera();
    else if (action === 'reset') this.session.resetVehicle();
    else if (action === 'pause') this.pause();
  }

  #switchVehicle() {
    const next = this.session.switchVehicle();
    if (!next) {
      this.hud.toast('Every buggy is taken');
      return;
    }
    this.hud.setVehicle(this.#vehicleName(next));
    this.#followVehicle(next, GAME.transitions.switchVehicle);
    this.flipHinted = false;
  }

  #cycleCamera() {
    const list = GAME.cameras;
    const next = list[(list.indexOf(this.settings.get('camera')) + 1) % list.length];
    this.settings.set('camera', next); // the settings listener moves the camera
    this.hud.toast(`Camera: ${CAMERA_NAMES[next]}`, 1200);
  }

  /** @param {Vehicle} vehicle @param {number} duration @param {THREE.Vector3[]} [via] */
  #followVehicle(vehicle, duration, via) {
    const view = this.view.viewOf(vehicle);
    if (view) this.rig.follow(view.root, this.settings.get('camera'), duration, via);
  }

  /** @param {Vehicle} vehicle */
  #vehicleName(vehicle) {
    return `${LIVERIES[vehicle.livery]?.label ?? ''} ${VEHICLE_TYPES[vehicle.typeKey]?.label ?? 'vehicle'}`.trim();
  }

  // Frame loop ----------------------------------------------------------------

  /** @param {number} now */
  #frame = (now) => {
    requestAnimationFrame(this.#frame);
    const dt = Math.min(Math.max((now - this.lastFrame) / 1000, 0), 0.1);
    this.lastFrame = now;
    this.#tick(dt);
  };

  /** @param {number} dt real seconds since the last frame */
  #tick(dt) {
    const controls = this.input.update(dt);
    if (this.state === 'playing') this.session.setControls(controls);
    const alpha = this.session.update(dt);
    this.view.update(alpha, dt, this.camera.position);
    this.rig.update(dt);
    this.#aimShadows();
    this.view.env.follow(this.camera.position);
    const menuShot = this.state === 'menu' && !this.rig.moving;
    this.graphics.setDepthOfField(menuShot);
    this.view.setMenuDressing(menuShot && this.quality.dof);
    this.#updateDriving(controls);
    this.hud.tickFps(dt, this.graphics.info);
    this.graphics.render(dt);
  }

  /** Shadows are sharpest in a small area, so keep that area where you're looking. */
  #aimShadows() {
    const env = this.view.env;
    if (this.state === 'menu' && !this.rig.moving) {
      env.focus(this.menuShot.subject, GAME.menuShadowRange);
      return;
    }
    const vehicle = this.state === 'menu' ? undefined : this.session.vehicle();
    const view = vehicle && this.view.viewOf(vehicle);
    env.focus(view ? view.root.position : this.rig.look, this.quality.shadowRange);
  }

  /** Speedo, motor and tyre sounds, and the flip hint for the buggy you're in. @param {Controls} controls */
  #updateDriving(controls) {
    const vehicle = this.state === 'menu' ? undefined : this.session.vehicle();
    const driving = this.state === 'playing' && vehicle;
    if (driving) {
      this.motor.update(Math.min(1, Math.abs(vehicle.speed) / vehicle.type.drive.topSpeed), controls.throttle);
      const touching = vehicle.wheels.filter((w) => w.contact);
      this.tyres.update({
        speed: vehicle.speed,
        slide: vehicle.slide,
        surface: touching[0]?.surface ?? 'grass',
        grounded: touching.length / vehicle.wheels.length,
      });
      this.motorOn = true;
    } else if (this.motorOn) {
      this.motor.silence();
      this.tyres.silence();
      this.motorOn = false;
    }
    if (!vehicle) return;
    this.hud.setSpeed(vehicle.speed, this.settings.get('units'));
    if (vehicle.needsReset && !this.flipHinted) {
      this.flipHinted = true;
      this.hud.toast(this.touch ? 'Flipped? Tap the reset button' : 'Flipped? Press R to reset', 3000);
    } else if (!vehicle.needsReset && vehicle.upright > 0.9) {
      this.flipHinted = false;
    }
  }

  /** A knock you hear where it happened, and a jolt if it was your buggy. @param {Impact} impact */
  #onImpact(impact) {
    this.right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.audio.knock(impact, this.camera.position, this.right);
    const mine = this.state === 'playing' ? this.session.vehicle()?.id : undefined;
    if (!mine || (impact.a !== mine && impact.b !== mine)) return;
    this.rig.shake(Math.min(1, impact.impulse / 9));
    if (this.touch && impact.impulse > 4) {
      try { navigator.vibrate?.(Math.round(Math.min(45, impact.impulse * 3))); } catch { /* not allowed here */ }
    }
  }

  // Settings and menus ----------------------------------------------------------

  #applyQuality() {
    this.quality = QUALITY_PRESETS[resolveQuality(this.settings.get('quality'), this.recommended)];
    setAnisotropy(Math.min(this.quality.anisotropy, this.graphics.renderer.capabilities.getMaxAnisotropy()));
    this.graphics.setQuality(this.quality);
    this.view.env.applyQuality(this.quality);
  }

  #openWhatsNew() {
    this.panels.whatsNew.open();
    markNewsSeen(VERSION);
    this.menu.setNews(false);
  }

  /** Phones: full screen and sideways, where the browser allows it. */
  #goFullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement || !el.requestFullscreen) return;
    el.requestFullscreen({ navigationUI: 'hide' })
      .then(() => /** @type {any} */ (screen.orientation)?.lock?.('landscape'))
      .catch(() => {}); // not allowed here (iPhone Safari): play in the window
  }
}
