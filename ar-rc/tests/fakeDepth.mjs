// A stand-in for a phone's depth camera, for the tests: a floor, some boxes, a pinhole camera.
// depthAt(u, v) answers the way WebXR does: distance along the camera's forward axis, metres.

// Column-major 4x4 helpers (same layout as WebXR and three.js).
export function perspective(fovYDeg, aspect, near = 0.02, far = 40) {
  const f = 1 / Math.tan((fovYDeg * Math.PI) / 360);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}

// Camera at `eye` looking at `target`, +Y up. Returns the camera's pose matrix (camera looks down its -Z).
export function lookAt(eye, target) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z = norm(sub(eye, target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, eye[0], eye[1], eye[2], 1];
}

// What Luke's phone does to distances (fitted to his recording of 21 Dec 2026): it reads short, and
// shorter the further away. true = read / (a + b * read), so read = a * true / (1 - b * true).
export const LUKES_PHONE = { a: 1.048, b: -0.084 };
export const readsLike = ({ a, b }) => (d) => (a * d) / (1 - b * d);

// boxes: [{ min: [x, y, z], max: [x, y, z] }]. The floor is y = 0.
// error: { scale, distort, noise, noiseGrows, rand }: scale multiplies every reading, distort(d)
// reshapes it, noise adds scatter (metres, uniform +/-); with noiseGrows the scatter grows with
// the square of the distance past 1 m, the way a real phone's does.
export function makeScene(boxes, { scale = 1, distort = null, noise = 0, noiseGrows = false, rand = Math.random } = {}) {
  function rayDistance(o, d) {
    let best = Infinity;
    if (d[1] < -1e-9) best = -o[1] / d[1];
    for (const b of boxes) {
      let t0 = 0, t1 = Infinity;
      for (let a = 0; a < 3; a++) {
        const inv = 1 / d[a];
        let n = (b.min[a] - o[a]) * inv, f = (b.max[a] - o[a]) * inv;
        if (n > f) [n, f] = [f, n];
        if (n > t0) t0 = n;
        if (f < t1) t1 = f;
      }
      if (t0 <= t1 && t0 > 1e-6 && t0 < best) best = t0;
    }
    return best;
  }
  // Returns the depthAt(u, v) function for a camera with pose `m` and projection `proj`.
  return function camera(m, proj) {
    const o = [m[12], m[13], m[14]];
    return (u, v) => {
      // view-space direction with z = -1, so the ray parameter is the forward distance
      const vx = (2 * u - 1 + proj[8]) / proj[0], vy = (1 - 2 * v + proj[9]) / proj[5], vz = -1;
      const d = [m[0] * vx + m[4] * vy + m[8] * vz, m[1] * vx + m[5] * vy + m[9] * vz, m[2] * vx + m[6] * vy + m[10] * vz];
      const t = rayDistance(o, d);
      if (!Number.isFinite(t)) return 0;
      const read = (distort ? distort(t) : t) * scale;
      return read + (noise ? (rand() * 2 - 1) * noise * (noiseGrows ? Math.max(1, t * t) : 1) : 0);
    };
  };
}

export const PHONE = perspective(64, 9 / 19.5); // a phone held upright

// Someone standing behind the car and filming it, the phone wobbling a little like a real hand.
export function scan(map, camera, frames, { eye = [0, 1.3, -0.9], target = [0.2, 0, 0.9], rand = Math.random, wobble = 0.05 } = {}) {
  for (let f = 0; f < frames; f++) {
    const e = [eye[0] + (rand() - 0.5) * wobble, eye[1] + (rand() - 0.5) * wobble, eye[2] + (rand() - 0.5) * wobble];
    const t = [target[0] + (rand() - 0.5) * 0.3, target[1], target[2] + (rand() - 0.5) * 0.3];
    const m = lookAt(e, t);
    map.addDepthFrame({ depthAt: camera(m, PHONE), proj: PHONE, gameFromView: m, jitterU: rand(), jitterV: rand() });
  }
}
