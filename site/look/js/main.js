// Tinkeryard look test: one small drivable scene for judging the look, the camera and the steering.
// Not the game. What carries over to the game: the models (art/), the looks (config/looks.js),
// the camera numbers (render/cameraRig.js) and whichever steering style Luke picks.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { LOOKS, LOOK_ORDER } from './config/looks.js';
import { START, TRACK, PROPS, MODELS, BOARD } from './config/sample.js';
import { createStage } from './render/stage.js';
import { loadModels } from './render/models.js';
import { createCameraRig } from './render/cameraRig.js';
import { createTrackPaint } from './render/paint.js';
import { createBoardFace } from './render/board.js';
import { createDust } from './render/dust.js';
import { createPhysicsWorld, STEP, FLOOR_HALF } from './sim/world.js';
import { createCrawlerRig } from './sim/crawlerRig.js';
import { CRAWLER_SPEC, CRAWLER_TUNE } from './sim/crawlerSpec.js';
import { createProps } from './sim/props.js';
import { qYaw } from './sim/vec.js';
import { createJoystick } from './input/stick.js';
import { createDrive, createKeys } from './input/drive.js';

const BUILT = '23 Dec 2026, 09:30'; // update with every push
const MAX_STEPS = 12; // physics steps per frame before the game slows down rather than spiralling
const STEER = { point: 'Point the stick', rc: 'Like a real RC' };
const STEER_NOTE = {
  point: 'Push the stick the way you want to go on the screen. Point it behind the car to back up.',
  rc: 'Up and down is throttle, left and right is steering, as on a real transmitter.',
};

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const saved = (() => { try { return JSON.parse(localStorage.getItem('tinkeryard.look.v1')) || {}; } catch { return {}; } })();
const save = () => { try { localStorage.setItem('tinkeryard.look.v1', JSON.stringify({ look: state.look, steer: state.steer })); } catch { /* private mode */ } };

const state = {
  look: LOOKS[params.get('look')] ? params.get('look') : LOOKS[saved.look] ? saved.look : LOOK_ORDER[0],
  steer: STEER[params.get('steer')] ? params.get('steer') : STEER[saved.steer] ? saved.steer : 'point',
};

async function boot() {
  const stage = createStage($('view'));
  const rig3 = createCameraRig();
  const [, models, shapes] = await Promise.all([RAPIER.init(), loadModels(MODELS), fetch('./models/shapes.json').then((r) => r.json())]);

  // ---- physics ---------------------------------------------------------------------------
  const phys = createPhysicsWorld(RAPIER);
  const rig = createCrawlerRig(RAPIER, phys.world, CRAWLER_SPEC, { ...CRAWLER_TUNE });
  const props = createProps(RAPIER, phys.world, PROPS, shapes);
  const yawOf = (deg) => qYaw(THREE.MathUtils.degToRad(deg));
  const setDown = (x, z, yawDeg) => { rig.setPose({ x, y: 0, z }, yawOf(yawDeg), 0.03); rig.input.throttle = 0; rig.input.steer = 0; };
  setDown(START.x, START.z, START.yaw);

  // ---- what you see ----------------------------------------------------------------------
  const paint = createTrackPaint(TRACK);
  stage.world.add(paint.group);

  const follow = (obj, body) => { const t = body.translation(), q = body.rotation(); obj.position.set(t.x, t.y, t.z); obj.quaternion.set(q.x, q.y, q.z, q.w); };
  const car = new THREE.Group();
  stage.world.add(car);
  const chassis = models.make('crawler', { node: 'chassis' });
  const holder = (name, flip) => { const g = new THREE.Group(), m = models.make('crawler', { node: name }); if (flip) m.rotation.y = Math.PI; g.add(m); car.add(g); return g; };
  const axles = [holder('axle', false), holder('axle', true)];
  const wheels = [holder('wheel', false), holder('wheel', true), holder('wheel', false), holder('wheel', true)]; // FL, FR, RL, RR: right-hand wheels are turned round
  car.add(chassis);
  // four coil-over shocks, each stretched between its mount on the chassis and its mount on the axle
  const shocks = rig.shocks.map((s) => { const obj = models.make('crawler', { node: 'shock' }); car.add(obj); return { obj, axle: s.axle === rig.bodies.axleF ? axles[0] : axles[1], upper: s.upper, lower: s.lower }; });
  const topEnd = new THREE.Vector3(), along = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function syncCar() {
    follow(chassis, rig.bodies.chassis); follow(axles[0], rig.bodies.axleF); follow(axles[1], rig.bodies.axleR);
    for (let i = 0; i < 4; i++) follow(wheels[i], rig.wheels[i]);
    for (const s of shocks) {
      topEnd.copy(s.upper).applyQuaternion(chassis.quaternion).add(chassis.position);
      s.obj.position.copy(s.lower).applyQuaternion(s.axle.quaternion).add(s.axle.position);
      along.subVectors(topEnd, s.obj.position);
      const length = along.length();
      s.obj.quaternion.setFromUnitVectors(UP, along.divideScalar(length));
      s.obj.scale.set(1, length, 1);
    }
  }

  const dust = createDust();
  stage.world.add(dust.mesh);
  const trail = [0, 0]; // metres each rear wheel has rolled since its last puff
  const boardFace = createBoardFace(BOARD);
  const things = props.items.map((item) => {
    const obj = models.make(item.kind, { swap: item.tint });
    stage.world.add(obj);
    follow(obj, item.body);
    if (item.kind === 'board') obj.add(boardFace.mesh);
    return { item, obj };
  });
  const pop = (t) => { const k = 1 - t; return 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; }; // springs out past full size, then settles

  function applyLook(name) {
    state.look = name;
    const look = LOOKS[name];
    stage.applyLook(look); models.applyLook(look); paint.applyLook(look); boardFace.draw(look); dust.applyLook(look);
    $('btn-look').textContent = look.name;
    document.documentElement.style.background = look.haze;
    document.querySelector('meta[name="theme-color"]').content = look.haze;
  }
  function applySteer(mode) {
    state.steer = mode;
    $('btn-steer').textContent = STEER[mode];
    $('steer-note').textContent = STEER_NOTE[mode];
  }
  applyLook(state.look); applySteer(state.steer);

  // ---- controls --------------------------------------------------------------------------
  const stick = createJoystick($('stick'));
  const keys = createKeys();
  const drive = createDrive();
  const menu = $('menu'), menuBtn = $('btn-menu');
  const openMenu = (open) => { menu.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); };
  menuBtn.addEventListener('click', () => openMenu(menu.hidden));
  $('view').addEventListener('pointerdown', () => openMenu(false));
  const acts = {
    look: () => { applyLook(LOOK_ORDER[(LOOK_ORDER.indexOf(state.look) + 1) % LOOK_ORDER.length]); save(); },
    steer: () => { applySteer(state.steer === 'point' ? 'rc' : 'point'); save(); },
    reset: () => { setDown(START.x, START.z, START.yaw); openMenu(false); },
  };
  menu.addEventListener('click', (e) => { const act = e.target.closest('[data-act]')?.dataset.act; if (act) acts[act](); });
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyL') acts.look();
    else if (e.code === 'KeyT') acts.steer();
    else if (e.code === 'KeyR') acts.reset();
    else if (e.code === 'Escape') openMenu(false);
  });
  $('build').textContent = `Look test, built ${BUILT}. Not the game yet.`;

  const hint = $('hint');
  const coarse = matchMedia('(pointer: coarse)').matches;
  hint.textContent = coarse ? 'Drag the stick to drive' : 'Arrow keys or WASD to drive. L changes the look.';
  hint.hidden = false;
  let driven = 0;

  // ---- the loop --------------------------------------------------------------------------
  const carPos = new THREE.Vector3(), vel = { x: 0, z: 0 };
  let acc = 0, last = performance.now(), upsideDown = 0, slow = 0;
  const stats = { stepMs: 0, fps: 0, frames: 0, since: last };
  if (params.get('cam')) { const [x, z, span] = params.get('cam').split(',').map(Number); rig3.fix({ x, z, span }); }

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const f = rig.forward(), yaw = Math.atan2(f.x, f.z);
    const input = stick.active ? stick : keys;
    const cmd = drive.read(state.steer, input, yaw, rig.speed());
    rig.input.throttle = cmd.throttle; rig.input.steer = cmd.steer;
    if (input.active && hint.hidden === false && (driven += dt) > 1.2) hint.hidden = true;

    acc = Math.min(acc + dt, STEP * MAX_STEPS);
    const t0 = performance.now(); let n = 0;
    while (acc >= STEP) { rig.preStep(STEP); phys.world.step(); acc -= STEP; n++; }
    if (n) stats.stepMs += ((performance.now() - t0) / n - stats.stepMs) * 0.1;

    const p = rig.bodies.chassis.translation(), v = rig.bodies.chassis.linvel();
    const edge = FLOOR_HALF - 6; // the sample yard is small: driving right off it puts the car back at the start
    if (!Number.isFinite(p.x + p.y + p.z) || p.y < -1 || p.y > 8 || Math.abs(p.x) > edge || Math.abs(p.z) > edge) setDown(START.x, START.z, START.yaw);
    // on its roof or side for a couple of seconds: stand it back up where it is
    upsideDown = rig.up().y < 0.2 ? upsideDown + dt : 0;
    if (upsideDown > 2.2) { setDown(p.x, p.z, THREE.MathUtils.radToDeg(Math.abs(f.y) < 0.8 ? yaw : 0)); upsideDown = 0; }
    props.update(dt, [{ x: p.x, z: p.z }]);

    syncCar();
    for (const { item, obj } of things) {
      if (item.fixed) continue;
      obj.visible = !item.gone;
      if (item.gone) continue;
      follow(obj, item.body);
      obj.scale.setScalar(item.pop > 0 ? Math.max(0.001, pop(item.pop)) : 1);
    }
    // dust from the two rear wheels while they are on the ground and moving
    const ground = Math.hypot(v.x, v.z);
    for (let i = 0; i < 2; i++) {
      const w = rig.wheels[2 + i].translation();
      trail[i] += ground * dt;
      if (trail[i] > 0.09 && ground > 0.3 && w.y < CRAWLER_SPEC.wheelRadius + 0.012) {
        trail[i] = 0;
        dust.puff(w.x + (Math.random() - 0.5) * 0.03, 0.012, w.z + (Math.random() - 0.5) * 0.03, -v.x * 0.25 + (Math.random() - 0.5) * 0.15, -v.z * 0.25 + (Math.random() - 0.5) * 0.15, 0.026 + Math.random() * 0.02);
      }
    }
    dust.update(dt);
    carPos.set(p.x, 0, p.z); vel.x = v.x; vel.z = v.z;
    rig3.update(dt, carPos, vel);
    stage.aim(rig3.target, rig3.span * 1.25);
    stage.renderer.render(stage.scene, rig3.camera);

    stats.frames++;
    if (now - stats.since > 1000) {
      stats.fps = Math.round((stats.frames * 1000) / (now - stats.since)); stats.frames = 0; stats.since = now;
      // a phone that cannot keep up gets a slightly softer picture instead of a jerky one
      slow = stats.fps < 40 && !document.hidden ? slow + 1 : 0;
      if (slow >= 3 && stage.renderer.getPixelRatio() > 1) { stage.renderer.setPixelRatio(Math.max(1, stage.renderer.getPixelRatio() - 0.25)); stage.resize(rig3.camera); slow = 0; }
    }
    requestAnimationFrame(frame);
  }

  addEventListener('resize', () => stage.resize(rig3.camera));
  stage.resize(rig3.camera);
  $('loading').hidden = true;
  requestAnimationFrame((t) => { last = t; frame(t); });

  // for the automated checks
  window.__look = {
    state, stats, rig, props, camera: rig3, stage, models, applyLook, applySteer, setDown,
    car: () => { const t = rig.bodies.chassis.translation(), fw = rig.forward(); return { x: t.x, y: t.y, z: t.z, yaw: Math.atan2(fw.x, fw.z), upY: rig.up().y, speed: rig.speed() }; },
  };
  window.__ready = true;
}

boot().catch((err) => {
  console.error(err);
  $('loading').textContent = 'Could not load the yard. Reload to try again.';
  $('loading').hidden = false;
});
