// Records a few seconds of what the phone measures in AR (its depth pictures and where the camera
// was for each), so the real-object map can be tuned on Luke's real rooms instead of an emulator.
// Nothing leaves the phone by itself: the result is a file the player saves and sends on.
// It holds depth readings and positions only, no camera pictures.
import { zipStore } from '../util/zip.js';

export function createRecorder({ everyMs = 190, maxFrames = 40 } = {}) {
  let frames = [], chunks = [], bytes = 0, until = 0, lastAt = 0, active = false, done = null;

  return {
    get active() { return active; },
    get frameCount() { return frames.length; },
    start(seconds, onDone) { frames = []; chunks = []; bytes = 0; lastAt = 0; active = true; until = performance.now() + seconds * 1000; done = onDone; },
    cancel() { active = false; frames = []; chunks = []; },
    // Call every AR frame while active. depthInfo may be null (no depth this frame). extra: anything worth noting per frame.
    capture(depthInfo, view, rootMatrixWorld, extra) {
      if (!active) return;
      const now = performance.now();
      if (depthInfo && now - lastAt >= everyMs && frames.length < maxFrames) {
        lastAt = now;
        const data = new Uint8Array(depthInfo.data.slice(0));
        frames.push({
          t: Math.round(now), w: depthInfo.width, h: depthInfo.height, k: depthInfo.rawValueToMeters,
          norm: Array.from(depthInfo.normDepthBufferFromNormView.matrix), proj: Array.from(view.projectionMatrix),
          view: Array.from(view.transform.matrix), root: Array.from(rootMatrixWorld), offset: bytes, bytes: data.length, ...extra,
        });
        chunks.push(data); bytes += data.length;
      }
      if (now >= until || frames.length >= maxFrames) { active = false; done?.(); }
    },
    // meta: anything to store alongside (phone check text, the map as it stood, settings). Returns a Blob.
    finish(meta) {
      const depth = new Uint8Array(bytes);
      let at = 0;
      for (const c of chunks) { depth.set(c, at); at += c.length; }
      const json = new TextEncoder().encode(JSON.stringify({ kind: 'ar-rc-recording', v: 1, ...meta, frames }));
      const zip = zipStore([{ name: 'meta.json', bytes: json }, { name: 'depth.bin', bytes: depth }]);
      frames = []; chunks = []; bytes = 0;
      return new Blob([zip], { type: 'application/zip' });
    },
  };
}
