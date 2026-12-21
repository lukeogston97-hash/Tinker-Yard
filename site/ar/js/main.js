// AR RC: boot and the top-level flow.
//   start    title screen, the crawler on show in the practice room
//   practice driving in the practice room (no camera)
//   scan     AR running, looking for the floor
//   drive    AR running, car on the real floor
import RAPIER from '../vendor/rapier/rapier.mjs';
import * as THREE from 'three';
import { createStage } from './stage.js';
import { createGame } from './game.js';
import { createSimRoom } from './ar/sim.js';
import { arSupport, startAR } from './ar/webxr.js';
import { createMarkers } from './ar/markers.js';
import { setPickSurface } from './ar/pick.js';
import { createJoystick } from './ui/joystick.js';
import { createHoldGesture } from './ui/hold.js';
import { createHud } from './ui/hud.js';
import { CRAWLER_TUNE } from './vehicles/crawlerSpec.js';
import { createHeightMap } from './world/heightmap.js';
import { createRealDots } from './world/realDots.js';
import { createOcclusion } from './ar/occlusion.js';
import { createRecorder } from './ar/recorder.js';

const VERSION = '0.0.1'; // Luke sets the version. Leave it until he says.
const BUILT = '21 Dec 2026, 11:47'; // update with every push, so the Phone check shows which build a phone has
const DOTS_KEY = 'arrc.dots', HIDE_KEY = 'arrc.hide';
const SETUP_KEY = 'arrc.setup.v1';
const SETUP = [
  { key: 'maxSpeed', label: 'Top speed', min: 0.4, max: 2, step: 0.05, format: (v) => `${v.toFixed(2)} m/s` },
  { key: 'steerMax', label: 'Steering lock', min: 0.35, max: 0.8, step: 0.01, format: (v) => `${Math.round(v * 57.3)}°` },
  { key: 'springRate', label: 'Springs', min: 200, max: 900, step: 10, format: (v) => `${v} N/m` },
  { key: 'damping', label: 'Shock damping', min: 4, max: 40, step: 1, format: (v) => String(v) },
  { key: 'tyreGrip', label: 'Tyre grip', min: 0.6, max: 2.2, step: 0.05, format: (v) => v.toFixed(2) },
  { key: 'realMin', label: 'Smallest real object', min: 0.02, max: 0.1, step: 0.005, format: (v) => `${(v * 100).toFixed(1)} cm` },
];
const REAL_MIN = 0.04; // lower picks up smaller things but also more false bumps on bare floor
const params = new URLSearchParams(location.search);
const clamp1 = (v) => Math.max(-1, Math.min(1, v));
const shape = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

const hud = createHud(VERSION);
const problems = [];
const report = (e) => {
  const msg = String(e?.reason?.message || e?.message || e?.reason || e);
  problems.push(msg); if (problems.length > 8) problems.shift();
  hud.toast(`Something went wrong: ${msg}`, 6000);
};
window.addEventListener('error', report);
window.addEventListener('unhandledrejection', report);

function keyboard() {
  const down = new Set();
  window.addEventListener('keydown', (e) => down.add(e.code));
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());
  const axis = (pos, neg) => (pos.some((k) => down.has(k)) ? 1 : 0) - (neg.some((k) => down.has(k)) ? 1 : 0);
  return { get x() { return axis(['ArrowRight', 'KeyD'], ['ArrowLeft', 'KeyA']); }, get y() { return axis(['ArrowUp', 'KeyW'], ['ArrowDown', 'KeyS']); } };
}

async function boot() {
  await RAPIER.init();
  const stage = createStage(document.getElementById('view'));
  const realMap = createHeightMap(); // what the phone has seen standing on the real floor
  const game = createGame(RAPIER, stage, { realMap });
  const dots = createRealDots(stage, realMap);
  const occlusion = createOcclusion(stage); // hides the car behind real things
  const recorder = createRecorder(); // a few seconds of the phone's readings, for tuning
  let recording = null; // the last finished recording (a Blob), waiting to be saved
  const markers = createMarkers(stage);
  const stick = createJoystick(hud.el.stick);
  const keys = keyboard();
  const support = await arSupport();
  setPickSurface(hud.el.ui);

  let mode = 'start', room = null, ar = null;
  let seed = Number(params.get('seed')) || (Math.floor(Math.random() * 9000) + 1);
  let dropAt = null, roofTime = 0, fps = 60, checkTick = 0, movedOnce = false, starting = false, toldAboutDots = false, toldNoDepth = false;
  const carPos = new THREE.Vector3();
  const view = () => ar || room; // whichever is showing the world right now

  // ---- setup (tuning) -------------------------------------------------------------------
  game.tune.realMin = REAL_MIN;
  try { Object.assign(game.tune, JSON.parse(localStorage.getItem(SETUP_KEY) || '{}')); } catch { /* no saved setup */ }
  realMap.setMinHeight(game.tune.realMin);
  const applySetup = (key, v) => {
    game.tune[key] = v; if (key === 'tyreGrip') game.rig.setTyreGrip(v); if (key === 'realMin') realMap.setMinHeight(v);
    try { localStorage.setItem(SETUP_KEY, JSON.stringify(Object.fromEntries(SETUP.map((d) => [d.key, game.tune[d.key]])))); } catch { /* private mode */ }
  };
  const drawSetup = () => hud.buildSetup(SETUP, game.tune, applySetup);
  game.rig.setTyreGrip(game.tune.tyreGrip); drawSetup();
  const setDots = (on) => { dots.setOn(on); document.getElementById('btn-dots').textContent = on ? 'Hide dots' : 'Show dots'; try { localStorage.setItem(DOTS_KEY, on ? '1' : '0'); } catch { /* private mode */ } };
  try { setDots(localStorage.getItem(DOTS_KEY) !== '0'); } catch { setDots(true); }
  const setHide = (on) => { occlusion.setOn(on); document.getElementById('btn-hide').textContent = on ? 'Turn off' : 'Turn on'; try { localStorage.setItem(HIDE_KEY, on ? '1' : '0'); } catch { /* private mode */ } };
  try { setHide(localStorage.getItem(HIDE_KEY) !== '0'); } catch { setHide(true); }

  // ---- flow ------------------------------------------------------------------------------
  function enterStart() {
    mode = 'start';
    room ??= createSimRoom(stage);
    room.setShowroom(true);
    game.clearRocks(); game.placeCar(0, 0, 0, { drop: 0.004 });
    markers.hideReticle(); markers.hideDrop(); stick.reset();
    hud.show('start');
    hud.arButton({ enabled: support.ok, label: 'Start AR' }); hud.practiceButton(true);
    document.getElementById('btn-save').hidden = !recording;
    hud.startNote(support.ok ? '' : 'This browser has no AR. It works in Chrome on an Android phone. The practice room works anywhere.');
  }

  function startPractice() {
    mode = 'practice';
    room.setShowroom(false);
    game.placeCar(0, 0, 0); game.setRocks(seed, 0, 0, 0);
    hud.show('play'); offerMoveHint();
  }

  async function beginAR() {
    if (starting) return;
    starting = true; hud.arButton({ enabled: false, label: 'Starting…' });
    try {
      // startAR asks the phone for AR before it waits for anything, so the tap still counts.
      ar = await startAR(stage, hud.el.ui, {
        realMap, occlusion, recorder,
        recordExtra: () => { const c = game.carState(); return { mode, car: [c.x, c.y, c.z, c.yaw, c.upY].map((v) => +v.toFixed(4)), fit: [+realMap.fit.a.toFixed(4), +realMap.fit.b.toFixed(4)] }; },
        onStart() { room?.end(); room = null; game.unplace(); game.clearRocks(); mode = 'scan'; hud.show('scan', { ar: true }); },
        onEnd: onArEnded,
      });
    } catch (e) {
      ar = null; stage.resize();
      enterStart();
      hud.startNote(`AR did not start (${e?.name || 'error'}: ${e?.message || e}). Tap Start AR to try again.`);
    } finally { starting = false; }
  }

  function onArEnded() {
    ar = null; stage.resize();
    enterStart();
  }

  function offerMoveHint() { if (!movedOnce) hud.hint('move', 'Hold on the floor to move the car', 9000); }

  // ---- taps and holds on the world -------------------------------------------------------
  const hold = createHoldGesture(document.getElementById('touch'), document.getElementById('hold-ring'), {
    canHold: () => (mode === 'drive' || mode === 'practice') && !hud.menuOpen(),
    onTap() {
      if (hud.menuOpen()) { hud.setMenu(false); return; }
      if (mode !== 'scan' || !ar) return;
      const result = ar.place();
      if (result === 'ok') {
        game.placeCar(0, 0, 0); game.setRocks(seed, 0, 0, 0);
        markers.hideReticle(); mode = 'drive'; hud.show('play', { ar: true }); offerMoveHint();
      } else hud.toast(result === 'not-floor' ? 'That is a wall or a slope. Aim at flat floor.' : 'Still looking for the floor. Move the phone slowly.', 2600);
    },
    onHoldStart: aimDrop, onHoldMove: aimDrop,
    onHoldEnd() {
      if (dropAt && !game.roomFor(dropAt.x, dropAt.z, dropAt.yaw)) hud.toast('No room for the car there. Pick a clearer spot.', 2600);
      else if (dropAt) { game.placeCar(dropAt.x, dropAt.z, dropAt.yaw); movedOnce = true; hud.clearHint('move'); hud.clearHint('roof'); }
      dropAt = null; markers.hideDrop();
    },
    onHoldCancel() { dropAt = null; markers.hideDrop(); },
  });
  function aimDrop(x, y) {
    const p = view()?.floorPoint(x, y);
    if (!p) { dropAt = null; markers.hideDrop(); return; }
    dropAt = { x: p.x, z: p.z, yaw: view().awayYaw(p.x, p.z) };
    markers.showDrop(dropAt.x, dropAt.z, dropAt.yaw);
  }

  // ---- buttons and menu ------------------------------------------------------------------
  hud.el.btnAR.addEventListener('click', beginAR);
  hud.el.btnPractice.addEventListener('click', startPractice);
  document.getElementById('btn-save').addEventListener('click', () => {
    if (!recording) return;
    const a = document.createElement('a'), d = new Date(), two = (n) => String(n).padStart(2, '0');
    a.href = URL.createObjectURL(recording);
    a.download = `ar-recording-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.zip`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    hud.startNote('Saved to your downloads. Attach that file to your chat with Claude.');
  });
  Object.assign(hud.actions, {
    'rocks-new'() { seed = (seed % 9000) + 1; const c = game.carState(); game.setRocks(seed, c.x, c.z, c.yaw); hud.setMenu(false); },
    'rocks-clear'() { game.clearRocks(); hud.setMenu(false); },
    flip() { game.flipUpright(); hud.clearHint('roof'); hud.setMenu(false); },
    dots() { setDots(!dots.on); hud.setMenu(false); },
    hide() { setHide(!occlusion.on); hud.setMenu(false); },
    record() {
      if (!ar || recorder.active) return;
      hud.setMenu(false);
      hud.hint('rec', 'Recording. Slowly look over the things that went wrong.');
      recorder.start(6, () => {
        const c = game.carState(), points = [];
        realMap.forEachSolid(c.x, c.z, 3.5, (x, z, h, tall) => points.push([+x.toFixed(3), +z.toFixed(3), +h.toFixed(3), tall ? 1 : 0]));
        recording = recorder.finish({
          version: VERSION, built: BUILT, when: new Date().toISOString(), phoneCheck: checkText(), setup: { ...game.tune },
          session: { depthUsage: ar?.session.depthUsage, depthDataFormat: ar?.session.depthDataFormat },
          map: { cell: realMap.cell, top: realMap.top, minHeight: realMap.minHeight, state: { ...realMap.state }, fit: { ...realMap.fit }, points },
        });
        hud.clearHint('rec');
        hud.toast('Recorded. Leave AR from the menu, then tap Save recording.', 9000);
      });
    },
    rescan() { if (!ar) return; ar.rescan(); game.unplace(); game.clearRocks(); mode = 'scan'; hud.show('scan', { ar: true }); },
    'setup-reset'() { Object.assign(game.tune, CRAWLER_TUNE, { realMin: REAL_MIN }); game.rig.setTyreGrip(game.tune.tyreGrip); realMap.setMinHeight(REAL_MIN); try { localStorage.removeItem(SETUP_KEY); } catch { /* fine */ } drawSetup(); },
    'check-copy'() { navigator.clipboard?.writeText(checkText()).then(() => hud.toast('Copied'), () => hud.toast('Could not copy. Take a screenshot instead.')); },
    leave() { if (ar) ar.end(); else enterStart(); },
    menuOpened() { hud.setCheck(checkText()); },
  });

  function checkText() {
    const lines = [`Build ${VERSION} (${BUILT})`, `AR in this browser: ${support.ok ? 'yes' : `no (${support.reason})`}`];
    if (ar) {
      const i = ar.info;
      lines.push(`AR features: ${i.features ? i.features.join(', ') : 'not reported'}`, `Controls overlay: ${i.overlay}`, `Tracking: ${i.tracking}`, `Anchor: ${i.anchors}`, `Depth: ${i.depth}`, `Depth read: ${i.read}`, `Real objects: ${i.real}`, `Car goes behind things: ${i.hiding}`);
    } else if (support.ok) lines.push('Start AR and place the car to see what this phone supports.');
    lines.push(`Screen: ${window.innerWidth}x${window.innerHeight} @${(window.devicePixelRatio || 1).toFixed(2)}`, `Speed: ${fps.toFixed(0)} fps, physics ${game.stats.stepMs.toFixed(2)} ms/step`);
    if (problems.length) lines.push(`Problems: ${problems.join(' | ')}`);
    lines.push(navigator.userAgent);
    return lines.join('\n');
  }

  // ---- every frame -----------------------------------------------------------------------
  let last = 0;
  function frame(dt, xrFrame) {
    if (dt > 0) fps += (1 / dt - fps) * 0.05;
    const playing = mode === 'drive' || mode === 'practice';
    game.rig.input.throttle = playing ? shape(clamp1(stick.y + keys.y), 1.5) : 0;
    game.rig.input.steer = playing ? shape(clamp1(stick.x + keys.x), 1.25) : 0;

    if (ar) {
      ar.update(xrFrame);
      if (mode === 'scan') {
        if (ar.hasHit && ar.hitIsFloor) { markers.showReticle(ar.aimMatrix); hud.coach('Tap to put the car here'); }
        else { markers.hideReticle(); hud.coach('Point at the floor and move the phone slowly'); }
      }
    }
    occlusion.tick();
    game.update(dt);
    const c = game.carState(); carPos.set(c.x, c.y, c.z);
    if (room) room.update(dt, carPos);
    dots.update(dt, c.x, c.z, !!ar && mode === 'drive');
    if (ar && mode === 'drive') { // say once what the dots are, or why there are none
      if (!toldAboutDots && dots.on && realMap.state.solidCount > 30) { toldAboutDots = true; hud.toast('Orange dots mark real things the phone has picked up. The car bumps into them.', 7000); }
      if (!toldNoDepth && ar.info.real.startsWith('off')) { toldNoDepth = true; hud.toast('This phone and browser do not share distance data, so the car only knows the floor.', 7000); }
    }
    hold.update();

    if (playing) {
      roofTime = game.isUpsideDown() ? roofTime + dt : 0;
      if (roofTime > 1.2) hud.hint('roof', 'On its roof. Hold on the floor to set it down again.');
      else if (roofTime === 0) hud.clearHint('roof');
    }
    if ((checkTick += dt) > 0.5) { checkTick = 0; if (hud.checkOpen()) hud.setCheck(checkText()); }
    stage.renderer.render(stage.scene, stage.camera);
  }

  enterStart();
  if (params.get('start') === 'practice') startPractice();

  // For the automated tests: ?manual=1 stops the clock so a script can step frames itself.
  window.__app = { game, stage, hud, markers, stick, realMap, dots, occlusion, recorder, frame, get recording() { return recording; }, get mode() { return mode; }, get ar() { return ar; }, get room() { return room; } };
  if (!params.has('manual')) {
    stage.renderer.setAnimationLoop((time, xrFrame) => {
      const dt = last ? Math.min(0.05, Math.max(0, (time - last) / 1000)) : 0;
      last = time; frame(dt, xrFrame);
    });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { stick.reset(); last = 0; } });
  window.__ready = true;
}

boot().catch((e) => { hud.startNote(`The game could not start: ${e?.message || e}`); hud.arButton({ enabled: false, label: 'Start AR' }); console.error(e); });
