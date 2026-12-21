// Augmented reality through WebXR (Chrome on Android). Finds the real floor, pins the game world
// to it, and reports what the phone supports.
//
// Not testable on a desk: everything here that touches the session is wrapped so that a missing
// feature degrades (no anchors, no depth) instead of breaking the game.
import * as THREE from 'three';
import { screenToFloor, cameraInGame } from './pick.js';
import { createDepthReader } from './depthReader.js';

export async function arSupport() {
  if (!navigator.xr) return { ok: false, reason: 'no-webxr' };
  try { return { ok: await navigator.xr.isSessionSupported('immersive-ar'), reason: 'no-ar' }; }
  catch (e) { return { ok: false, reason: String(e?.message || e) }; }
}

let askForDepth = true; // dropped for the rest of the visit if a phone refuses the request because of it

// onStart runs as soon as the phone has agreed to AR (before the first AR frame); onEnd when AR is over.
// Optional helpers, all fed from the phone's distance readings once the car is placed:
//   realMap    (world/heightmap.js) learns what stands on the floor
//   occlusion  (ar/occlusion.js) hides the car behind real things
//   recorder   (ar/recorder.js) keeps a few seconds of readings for tuning; recordExtra() adds notes per frame
export async function startAR(stage, overlayRoot, { onStart, onEnd, realMap, occlusion, recorder, recordExtra } = {}) {
  const { renderer, worldRoot } = stage;
  const base = { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay', 'anchors'], domOverlay: { root: overlayRoot } };
  // Depth is only measured and reported for now (menu, Phone check). Real-object collisions will use it.
  const withDepth = { ...base, optionalFeatures: [...base.optionalFeatures, 'depth-sensing'], depthSensing: { usagePreference: ['cpu-optimized'], dataFormatPreference: ['luminance-alpha', 'float32'] } };
  let session, depthAsked = askForDepth;
  try { session = await navigator.xr.requestSession('immersive-ar', depthAsked ? withDepth : base); }
  catch (err) {
    // Retry without depth only when the browser did not understand the request. Anything else
    // (the player said no, AR is busy) is reported as it is.
    if (!depthAsked || !['NotSupportedError', 'TypeError'].includes(err?.name)) throw err;
    session = await navigator.xr.requestSession('immersive-ar', base); // may need a second tap; the caller reports it
    askForDepth = false; depthAsked = false;
  }

  onStart?.();
  let hitSource;
  try {
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
    const viewerSpace = await session.requestReferenceSpace('viewer');
    hitSource = await session.requestHitTestSource({ space: viewerSpace });
  } catch (err) {
    try { await session.end(); } catch { /* already over */ }
    throw err; // the caller goes back to the start screen and says why
  }

  const viewWorld = new THREE.Matrix4(), viewProj = new THREE.Matrix4();
  const hitMatrix = new THREE.Matrix4(), aim = new THREE.Matrix4(), m = new THREE.Matrix4(), gameFromView = new THREE.Matrix4();
  const pos = new THREE.Vector3(), up = new THREE.Vector3(), cam = new THREE.Vector3(), fwd = new THREE.Vector3(), left = new THREE.Vector3(), scl = new THREE.Vector3();
  let hasHit = false, hitIsFloor = false, placed = false, ended = false, frames = 0;
  let anchor = null, anchorOffset = null, wantAnchor = false, placeCount = 0;
  let lastDepthAt = 0, depthFaults = 0;
  const reader = createDepthReader();
  const enabled = () => { try { return session.enabledFeatures ? [...session.enabledFeatures] : null; } catch { return null; } };
  const info = { features: enabled(), overlay: session.domOverlayState?.type ?? 'none', anchors: 'not used yet', depth: 'not checked yet', tracking: 'starting', real: 'waiting', read: 'not started', hiding: 'waiting' };

  // Build the game's frame at the hit: Y along the surface normal, Z pointing away from the player.
  function computeAim() {
    pos.setFromMatrixPosition(hitMatrix); up.setFromMatrixColumn(hitMatrix, 1).normalize();
    cam.setFromMatrixPosition(viewWorld);
    fwd.subVectors(pos, cam); fwd.addScaledVector(up, -fwd.dot(up));
    if (fwd.lengthSq() < 1e-6) { fwd.set(0, 0, -1).transformDirection(viewWorld); fwd.addScaledVector(up, -fwd.dot(up)); }
    fwd.normalize(); left.crossVectors(up, fwd).normalize();
    aim.makeBasis(left, up, fwd).setPosition(pos);
    hitIsFloor = up.y > 0.8; // the AR space is gravity-aligned, so a floor's normal points up
  }

  function probeDepth(frame, view) {
    try {
      if (!depthAsked) { info.depth = 'not asked for (this browser refused the request with it)'; return; }
      const feats = enabled();
      if (feats && !feats.includes('depth-sensing')) { info.depth = 'not available on this phone'; return; }
      const d = frame.getDepthInformation?.(view);
      if (!d) { info.depth = feats ? 'on, waiting for data' : 'no data'; return; }
      const centre = d.getDepthInMeters ? d.getDepthInMeters(0.5, 0.5) : NaN;
      info.depth = `${d.width}x${d.height} (${session.depthUsage || '?'}, ${session.depthDataFormat || '?'}), centre ${Number.isFinite(centre) ? centre.toFixed(2) + ' m' : 'n/a'}`;
    } catch (e) { info.depth = `not available (${e?.name || 'error'})`; }
  }

  // Everything that uses the phone's distance readings, once per AR frame: hiding the car behind
  // real things (every frame), the map of real objects (about ten times a second), the recorder.
  // Only once the car is placed (the map lives in game space) and while tracking is solid.
  function depthStep(frame, view) {
    if (!depthAsked || depthFaults > 20) return;
    try {
      const d = frame.getDepthInformation?.(view);
      if (!d || !d.getDepthInMeters) { info.real = 'no distance data from this phone'; recorder?.capture(null, view, worldRoot.matrixWorld.elements); return; }
      reader.begin(d, session.depthDataFormat);
      info.read = reader.mode;
      recorder?.capture(d, view, worldRoot.matrixWorld.elements, recordExtra?.());
      if (!placed) return;
      if (occlusion) { occlusion.update(reader.at, !reader.fast, realMap ? realMap.correct : null); info.hiding = occlusion.on ? 'on' : 'switched off'; }
      const now = performance.now();
      if (!realMap || now - lastDepthAt < 90) return;
      lastDepthAt = now;
      gameFromView.copy(worldRoot.matrixWorld).invert().multiply(viewWorld);
      realMap.addDepthFrame({
        depthAt: reader.at, proj: view.projectionMatrix, gameFromView: gameFromView.elements,
        jitterU: Math.random() * 0.98, jitterV: Math.random() * 0.98,
      });
      const st = realMap.state;
      info.real = st.scaleKnown ? `on, ${st.solidCount} points, distance fix x${st.scale1.toFixed(2)} at 1 m, x${st.scale2.toFixed(2)} at 2 m` : 'on, looking for the floor';
    } catch (e) {
      depthFaults++;
      info.real = `distance data failed (${e?.name || 'error'}: ${e?.message || e})`;
    }
  }

  function update(frame) {
    if (!frame || ended) return;
    const ref = renderer.xr.getReferenceSpace();
    if (!ref) return;
    frames++;
    const pose = frame.getViewerPose(ref);
    const view = pose && pose.views.length ? pose.views[0] : null;
    if (view) {
      viewWorld.fromArray(view.transform.matrix); viewProj.fromArray(view.projectionMatrix);
      info.tracking = pose.emulatedPosition ? 'limited (move the phone)' : 'good';
      if (frames % 45 === 10) probeDepth(frame, view);
    } else info.tracking = 'lost';

    hasHit = false;
    if (!placed || wantAnchor) {
      const results = frame.getHitTestResults(hitSource);
      const hit = results.length ? results[0] : null;
      const hp = hit ? hit.getPose(ref) : null;
      if (!placed && hp) { hitMatrix.fromArray(hp.transform.matrix); hasHit = true; computeAim(); }
      if (placed && wantAnchor) { wantAnchor = false; requestAnchor(frame, hp ? hit : null, ref); }
    }

    // Keep the game world glued to the anchor as the phone refines its map of the room.
    if (placed && anchor) {
      let ap = null;
      try { ap = frame.getPose(anchor.anchorSpace, ref); } catch { ap = null; }
      if (ap) {
        m.fromArray(ap.transform.matrix);
        if (!anchorOffset) { worldRoot.updateMatrix(); anchorOffset = m.clone().invert().multiply(worldRoot.matrix); }
        m.multiply(anchorOffset).decompose(worldRoot.position, worldRoot.quaternion, scl);
      }
    }
    worldRoot.updateMatrixWorld(true);
    if (view && !pose.emulatedPosition) depthStep(frame, view);
  }

  // An anchor is a point the phone keeps fixed to the real room while it refines its map. It can
  // only be asked for from inside an AR frame, so place() sets a flag and the next frame asks.
  // Best is one tied to the floor surface under the reticle; failing that, one at the world's origin.
  function requestAnchor(frame, hit, ref) {
    const feats = enabled();
    if (feats && !feats.includes('anchors')) { info.anchors = 'not available on this phone'; return; }
    let asked = null;
    try {
      if (hit?.createAnchor) asked = hit.createAnchor();
      else if (frame.createAnchor && typeof XRRigidTransform !== 'undefined') {
        const t = worldRoot.position, q = worldRoot.quaternion;
        asked = frame.createAnchor(new XRRigidTransform({ x: t.x, y: t.y, z: t.z, w: 1 }, { x: q.x, y: q.y, z: q.z, w: q.w }), ref);
      }
    } catch { asked = null; }
    if (!asked) { info.anchors = 'not available'; return; }
    const forPlace = placeCount;
    asked.then((a) => {
      if (placed && forPlace === placeCount && !ended) { anchor = a; anchorOffset = null; info.anchors = 'on'; }
      else { try { a.delete?.(); } catch { /* fine */ } }
    }).catch(() => { info.anchors = 'not available'; });
  }

  // Pin the game world where the reticle is. Returns 'ok', 'no-surface' or 'not-floor'.
  function place() {
    if (!hasHit) return 'no-surface';
    if (!hitIsFloor) return 'not-floor';
    aim.decompose(worldRoot.position, worldRoot.quaternion, scl);
    worldRoot.updateMatrix(); worldRoot.updateMatrixWorld(true);
    placed = true; placeCount++; anchor = null; anchorOffset = null;
    wantAnchor = true; info.anchors = 'asking';
    realMap?.clear();
    if (!depthAsked || (enabled() && !enabled().includes('depth-sensing'))) info.real = 'off: this phone and browser do not share distance data';
    return 'ok';
  }
  function rescan() { placed = false; placeCount++; wantAnchor = false; try { anchor?.delete?.(); } catch { /* fine */ } anchor = null; anchorOffset = null; info.anchors = 'not used yet'; realMap?.clear(); occlusion?.stop(); info.real = 'waiting'; }

  session.addEventListener('end', () => {
    ended = true; realMap?.clear(); occlusion?.stop(); recorder?.cancel();
    try { hitSource.cancel?.(); } catch { /* fine */ }
    worldRoot.position.set(0, 0, 0); worldRoot.quaternion.identity(); worldRoot.updateMatrixWorld(true);
    onEnd?.();
  });

  return {
    kind: 'ar', session, info, update, place, rescan,
    get hasHit() { return hasHit; },
    get hitIsFloor() { return hitIsFloor; },
    get aimMatrix() { return aim; },
    floorPoint: (clientX, clientY) => screenToFloor(clientX, clientY, viewWorld, viewProj, worldRoot),
    awayYaw(x, z) { cameraInGame(viewWorld, worldRoot, cam); return Math.atan2(x - cam.x, z - cam.z); },
    end() { if (!ended) session.end().catch(() => {}); },
  };
}
