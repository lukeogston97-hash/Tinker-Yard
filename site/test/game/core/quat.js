// Tiny quaternion helpers so the simulation does not depend on the renderer.
// Quaternions are { x, y, z, w }.

/** @typedef {{ x: number, y: number, z: number, w: number }} Quat */
/** @typedef {{ x: number, y: number, z: number }} Vec */

/** @param {number} yaw radians about +Y @returns {Quat} */
export function quatFromYaw(yaw) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}

/** Euler XYZ (same order as Three.js) to quaternion. @param {number} x @param {number} y @param {number} z @returns {Quat} */
export function quatFromEuler(x, y, z) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 + s1 * s2 * c3,
    w: c1 * c2 * c3 - s1 * s2 * s3,
  };
}

/** a * b @param {Quat} a @param {Quat} b @returns {Quat} */
export function quatMultiply(a, b) {
  return {
    x: a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
    y: a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
    z: a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

/** Rotate a vector by a quaternion. @param {Quat} q @param {Vec} v @returns {Vec} */
export function rotate(q, v) {
  const ix = q.w * v.x + q.y * v.z - q.z * v.y;
  const iy = q.w * v.y + q.z * v.x - q.x * v.z;
  const iz = q.w * v.z + q.x * v.y - q.y * v.x;
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  return {
    x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
  };
}

/** Heading (yaw about +Y) of a body's +X axis. @param {Quat} q */
export function yawOf(q) {
  const f = rotate(q, { x: 1, y: 0, z: 0 });
  return Math.atan2(-f.z, f.x);
}
