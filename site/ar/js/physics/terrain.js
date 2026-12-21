// Makes the map of real objects (world/heightmap.js) solid: a square patch of height-field
// collider that follows the car. Only the patch near the car is ever in the physics world,
// and it is rebuilt at most a few times a second, and only when the map changed nearby.
//
// Three things keep it well behaved:
//   - small gaps are closed. The phone sees a thing as scattered points; any gap too narrow
//     for the car to have driven through is filled in, so a wall is a wall and a box top is a top
//   - the ground directly under the car is frozen while the car is on it, so something newly
//     detected there cannot throw the car in the air. It becomes solid once the car has moved off
//   - flat floor in the patch sits a few millimetres below the real floor collider, so the
//     ordinary floor does the carrying and only real objects stick up through it
import { G, STATIC_WORLD } from './groups.js';

// The part of the ground the car is standing on, measured from the middle of the chassis (metres):
// from the front of the front tyres to the back of the rear tyres, and one map cell outside the
// tyre walls. Nothing may rise here while the car is on it. The bumper and tail overhang past
// this on purpose: if a wall turns up there the car is nudged back out of it, which is right,
// whereas keeping that strip frozen too would let the car push through a wall it was nosed up to.
const FOOT = { front: 0.215, rear: 0.215, side: 0.165 };
const BODY = { front: 0.266, rear: 0.236 }; // bumper and tail, for setting the car down on things
const WALL = 1.0; // height (m) given to things the map marks as tall: nothing the car could get its wheels over

export function createTerrain(RAPIER, world, map, { span = 1.8, minInterval = 0.25, sink = 0.004, bridge = 3 } = {}) {
  const cells = Math.round(span / map.cell / 2) * 2; // cells per side of the patch (even)
  const side = cells + 1;
  const work = new Float32Array(side * side); // patch heights, row by row along X (index ix + jz * side)
  const heights = new Float32Array(side * side); // the same in Rapier's layout: row = along Z, column = along X
  const active = new Float32Array(map.n * map.n); // what is in the collider right now, by map point (0 outside the patch)
  let body = null, i0 = 0, j0 = 0, hasPatch = false, builtVersion = -1, since = Infinity;
  const stats = { builds: 0, solidInPatch: 0, buildMs: 0 };

  function drop() {
    if (body) { world.removeRigidBody(body); body = null; }
    if (hasPatch) for (let jz = 0; jz <= cells; jz++) active.fill(0, i0 + (j0 + jz) * map.n, i0 + (j0 + jz) * map.n + side);
    hasPatch = false; stats.solidInPatch = 0;
  }

  // Fill runs of up to `bridge` empty points that have something solid at both ends.
  // start: first index of the line, step: distance between neighbours on it.
  function closeLine(start, step) {
    let last = -1;
    for (let k = 0; k < side; k++) {
      const h = work[start + k * step];
      if (h <= 0) continue;
      if (last >= 0 && k - last > 1 && k - last <= bridge + 1) {
        const a = work[start + last * step], fill = a < h ? a : h;
        for (let q = last + 1; q < k; q++) work[start + q * step] = fill;
      }
      last = k;
    }
  }

  // car: { x, z, yaw } where the car is. freezeUnderCar false = the car has just been lifted
  // and put down, so there is nothing to protect.
  function build(car, freezeUnderCar = true) {
    const t0 = performance.now();
    const n = map.n, c = map.committed, cell = map.cell, half = map.half;
    const ni0 = Math.min(n - side, Math.max(0, Math.round((car.x + half) / cell) - cells / 2));
    const nj0 = Math.min(n - side, Math.max(0, Math.round((car.z + half) / cell) - cells / 2));
    // forget what is leaving the patch
    if (hasPatch && (ni0 !== i0 || nj0 !== j0)) {
      for (let jz = 0; jz <= cells; jz++) for (let ix = 0; ix <= cells; ix++) {
        const gi = i0 + ix, gj = j0 + jz;
        if (gi < ni0 || gi > ni0 + cells || gj < nj0 || gj > nj0 + cells) active[gi + gj * n] = 0;
      }
    }
    i0 = ni0; j0 = nj0;

    const tall = map.tall;
    for (let jz = 0; jz <= cells; jz++) for (let ix = 0; ix <= cells; ix++) { const g = i0 + ix + (j0 + jz) * n; work[ix + jz * side] = tall[g] && c[g] > 0 ? WALL : c[g]; }
    for (let jz = 0; jz <= cells; jz++) closeLine(jz * side, 1);
    for (let ix = 0; ix <= cells; ix++) closeLine(ix, side);

    const sin = Math.sin(car.yaw || 0), cos = Math.cos(car.yaw || 0);
    let solid = 0;
    for (let jz = 0; jz <= cells; jz++) {
      const dz = (j0 + jz) * cell - half - car.z;
      for (let ix = 0; ix <= cells; ix++) {
        const idx = i0 + ix + (j0 + jz) * n, dx = (i0 + ix) * cell - half - car.x;
        let h = work[ix + jz * side];
        if (freezeUnderCar) { // forward is (sin, cos), the car's left is (cos, -sin)
          const along = dx * sin + dz * cos;
          if (along < FOOT.front && along > -FOOT.rear && Math.abs(dx * cos - dz * sin) < FOOT.side) h = active[idx];
        }
        active[idx] = h;
        if (h > 0) solid++;
        heights[jz + ix * side] = h > 0 ? h : -sink;
      }
    }
    if (body) { world.removeRigidBody(body); body = null; }
    hasPatch = true; builtVersion = map.state.version; since = 0; stats.builds++; stats.solidInPatch = solid;
    if (solid) {
      body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation((i0 + cells / 2) * cell - half, 0, (j0 + cells / 2) * cell - half));
      const size = cells * cell;
      world.createCollider(
        RAPIER.ColliderDesc.heightfield(cells, cells, heights, { x: size, y: 1, z: size }, RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES)
          .setFriction(1.0).setRestitution(0.02).setCollisionGroups(STATIC_WORLD(G.REAL)), body);
    }
    stats.buildMs = performance.now() - t0;
  }

  // Call every frame with where the car is: { x, z, yaw }.
  function update(dt, car) {
    since += dt;
    if (!hasPatch) { if (map.state.solidCount > 0) build(car); return; }
    const ci = Math.round((car.x + map.half) / map.cell) - cells / 2, cj = Math.round((car.z + map.half) / map.cell) - cells / 2;
    const wandered = Math.abs(ci - i0) > cells * 0.2 || Math.abs(cj - j0) > cells * 0.2;
    if (wandered) { build(car); return; }
    if (since < minInterval || map.state.version === builtVersion) return;
    const cx = (i0 + cells / 2) * map.cell - map.half, cz = (j0 + cells / 2) * map.cell - map.half;
    if (map.changedSince(builtVersion, cx, cz, span / 2 + bridge * map.cell)) build(car);
    else builtVersion = map.state.version; // changed, but not near here
  }

  // The car has been picked up and put down at (x, z): rebuild around it with nothing frozen.
  function recentre(x, z) { if (map.state.solidCount > 0 || hasPatch) build({ x, z, yaw: 0 }, false); }

  // Tallest real thing under where the car would sit at (x, z) facing `yaw`, so it can be set
  // down on top of it instead of inside it. 0 when the spot is clear.
  function tallestUnder(x, z, yaw = 0) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw), pad = map.cell;
    let t = 0;
    map.forEachSolid(x, z, BODY.front + 2 * pad, (px, pz, h, isTall) => {
      const dx = px - x, dz = pz - z, along = dx * sin + dz * cos;
      if (isTall) h = WALL;
      if (h > t && along < BODY.front + pad && along > -BODY.rear - pad && Math.abs(dx * cos - dz * sin) < FOOT.side) t = h;
    });
    return t;
  }

  // Is a wall (or anything else too tall to sit on) where the car would go?
  const blockedAt = (x, z, yaw = 0) => tallestUnder(x, z, yaw) >= WALL;

  return { update, recentre, rebuild: (car) => build(car), tallestUnder, blockedAt, drop, stats, get hasCollider() { return !!body; } };
}
