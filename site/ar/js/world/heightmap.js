// What stands on the real floor around the car, learned from the phone's distance measurements.
// Pure maths: no three.js and no DOM, so the same code runs in the Node tests.
//
// Game space: the floor is the plane y = 0. The map is a square grid of points on that plane, a
// window `size` metres across that travels with the car (follow), so there is no edge to drive off:
// what scrolls out behind is forgotten and learned again if the car comes back. Each point
// remembers how tall the thing standing there is, but only inside the band the car can touch
// (up to `top`). Anything taller, a table top say, is ignored, so the car can still drive underneath.
// Points sit on a fixed lattice: point (ci, cj) is at x = ci * cell, z = cj * cell, wherever the window is.
//
// A phone measures distance to within a few centimetres, and gets it wrong in patches. So:
//   - nothing lower than `minHeight` counts (that is the floor, plus error)
//   - a point has to be seen as "something there" several times before it turns solid,
//     and it melts away again once the floor is seen through it (things get moved)
//   - every frame the measurements are corrected so the floor they show lands on the floor the
//     game already knows. Luke's phone (recording of 21 Dec 2026) reads short, and shorter the
//     further away: 4% at 1 m, 14% at 2 m, which stands the floor up like a ramp. The error
//     follows true = read / (a + b * read) closely, so that is what gets fitted, from the floor
//     in view, and applied to every reading according to its own distance
//   - close-up readings count for more than far ones. A phone's error grows with distance, so
//     from far away only bigger things are believed, and a close look confirms or clears quickly
//   - a thing only gets shorter when the phone has actually seen through the space it took up.
//     Seeing just the foot of a wall (its top out of shot) is no reason to shrink the wall.
//   - a thing that fills the band and visibly carries on above it (a wall, a cupboard, a chair
//     leg) is marked `tall`, so the physics can treat it as too high to climb over

const HIT_ON = 3; // sightings before a point turns solid
const HIT_MAX = 8; // most sightings remembered, so a moved object clears in about a second
const COMMIT_STEP = 0.012; // a solid point's height has to move this far (m) before consumers are told
const SEE_THROUGH = 0.03; // a sight line has to pass this far (m) below a thing's top before the top comes down
const NEAR = 1.2; // metres: readings from within this distance are taken at face value
// For fitting the distance correction: floor readings are sorted by how far away they were taken
// (DB slices from D0, DW metres each), and in each slice a histogram finds the typical value.
const DB = 15, D0 = 0.3, DW = 0.2, RB = 130, R0 = 0.6, RW = 0.004;

export function createHeightMap({ size = 6, cell = 0.03, top = 0.32, minHeight: startMinHeight = 0.04, maxRange = 3.5 } = {}) {
  let minHeight = startMinHeight; // anything lower than this is treated as floor
  const n = Math.round(size / cell) + 1; // points per side
  const mid = Math.floor((n - 1) / 2);
  let wi = -mid, wj = -mid; // lattice position of the window's first point: starts centred on the origin
  const raw = new Float32Array(n * n); // running estimate of height at each point
  const committed = new Float32Array(n * n); // what consumers use: 0 unless solid, and it only moves in steps
  const hits = new Float32Array(n * n); // weight of evidence that something stands here
  const solid = new Uint8Array(n * n);
  const tall = new Uint8Array(n * n); // 1 where the thing carries on above the band (walls and the like)
  const tallHits = new Int8Array(n * n);
  const frameAbove = new Uint8Array(n * n); // a reading landed just above the band here this frame
  const frameMax = new Float32Array(n * n).fill(-Infinity); // tallest reading that landed on each point this frame
  const frameClear = new Float32Array(n * n).fill(Infinity); // lowest sight line that passed over each point this frame
  const frameHit = new Uint8Array(n * n); // a reading here was tall enough to count, given how far away it was taken
  const frameWeight = new Float32Array(n * n); // how much this frame's view of the point is worth (closest reading)
  const frameSees = new Float32Array(n * n).fill(Infinity); // the smallest thing this frame's readings could have made out here
  const histo = new Uint16Array(DB * RB), sliceCount = new Uint16Array(DB);
  const fit = { a: 1, b: 0 }; // the distance correction: true distance = read / (a + b * read)
  const correct = (d) => { const q = fit.a + fit.b * d; return d / (q > 0.55 ? q : 0.55); };
  let touched = new Int32Array(8192), touchedCount = 0;
  let depth = new Float32Array(0), px = new Float32Array(0), py = new Float32Array(0), pz = new Float32Array(0);
  let ratios = new Float32Array(0);
  const state = { version: 0, solidCount: 0, scale: 1, scaleKnown: false, scale1: 1, scale2: 1, frames: 0, lastUsed: 0, lastFloor: 0, moves: 0 };
  // The map is also cut into coarse tiles that remember when they last changed, so whoever
  // uses the map (the physics, the dots) can ignore changes that are nowhere near them.
  const TILE = 16, tn = Math.ceil(n / TILE);
  const tileVersion = new Int32Array(tn * tn);

  const cellOf = (metres) => Math.round(metres / cell);
  const index = (x, z) => {
    const ix = Math.round(x / cell) - wi, iz = Math.round(z / cell) - wj;
    return ix < 0 || iz < 0 || ix >= n || iz >= n ? -1 : ix + iz * n;
  };
  const at = (ci, cj) => { const i = ci - wi, j = cj - wj; return i < 0 || j < 0 || i >= n || j >= n ? -1 : i + j * n; };

  // Slide everything the map remembers by whole points; what comes into the window starts empty.
  function slide(a, di, dj) {
    const old = a.slice();
    a.fill(0);
    const i0 = Math.max(0, -di), i1 = Math.min(n, n - di);
    if (i1 <= i0) return;
    for (let j = Math.max(0, -dj); j < Math.min(n, n - dj); j++) a.set(old.subarray(i0 + di + (j + dj) * n, i1 + di + (j + dj) * n), i0 + j * n);
  }

  // Keep the window centred on (x, z): call it with where the car is. The window only moves once
  // the car is a good way off centre, so this is cheap to call every frame. True when it moved.
  function follow(x, z) {
    const di = cellOf(x) - mid - wi, dj = cellOf(z) - mid - wj;
    const slack = Math.floor(n / 6);
    if (Math.abs(di) < slack && Math.abs(dj) < slack) return false;
    for (const a of [raw, committed, hits, solid, tall, tallHits]) slide(a, di, dj);
    wi += di; wj += dj;
    let count = 0;
    for (let i = 0; i < solid.length; i++) count += solid[i];
    state.solidCount = count; state.moves++;
    state.version++; tileVersion.fill(state.version); // everyone using the map should look again
    return true;
  }

  function clear() {
    raw.fill(0); committed.fill(0); hits.fill(0); solid.fill(0); tall.fill(0); tallHits.fill(0); fit.a = 1; fit.b = 0;
    state.version++; state.solidCount = 0; state.scale = 1; state.scaleKnown = false; state.frames = 0;
    tileVersion.fill(state.version);
  }

  // Has anything changed since `version` inside the square of half-width `r` around (x, z)?
  function changedSince(version, x, z, r) {
    const a0 = Math.max(0, Math.floor((Math.floor((x - r) / cell) - wi) / TILE)), a1 = Math.min(tn - 1, Math.floor((Math.ceil((x + r) / cell) - wi) / TILE));
    const b0 = Math.max(0, Math.floor((Math.floor((z - r) / cell) - wj) / TILE)), b1 = Math.min(tn - 1, Math.floor((Math.ceil((z + r) / cell) - wj) / TILE));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (tileVersion[a + b * tn] > version) return true;
    return false;
  }

  // One frame of distance measurements.
  //   depthAt(u, v)  distance in metres along the camera's forward axis at view position (u, v),
  //                  u across from the left edge, v down from the top edge, both 0..1; 0 or NaN = unknown
  //   proj           the view's projection matrix (16 numbers, column-major)
  //   gameFromView   the camera's pose in game space (16 numbers, column-major)
  //   cols, rows     how many samples to take across and down
  //   jitterU/V      0..1, shifts the sample grid so successive frames look between each other's samples
  function addDepthFrame({ depthAt, proj, gameFromView: m, cols = 60, rows = 106, jitterU = 0.5, jitterV = 0.5 }) {
    const count = cols * rows;
    if (depth.length < count) { depth = new Float32Array(count); px = new Float32Array(count); py = new Float32Array(count); pz = new Float32Array(count); ratios = new Float32Array(count); }
    const ox = m[12], oy = m[13], oz = m[14]; // camera position
    const p0 = proj[0], p5 = proj[5], p8 = proj[8], p9 = proj[9];

    // 1. read the distances and turn each into a point in game space (before any correction)
    for (let r = 0, i = 0; r < rows; r++) {
      const v = (r + jitterV) / rows, ny = 1 - 2 * v;
      for (let c = 0; c < cols; c++, i++) {
        const u = (c + jitterU) / cols;
        let d = depthAt(u, v);
        if (!(d > 0.15) || d > maxRange) { depth[i] = 0; continue; }
        depth[i] = d;
        const vx = (d * (2 * u - 1 + p8)) / p0, vy = (d * (ny + p9)) / p5, vz = -d;
        px[i] = m[0] * vx + m[4] * vy + m[8] * vz + ox;
        py[i] = m[1] * vx + m[5] * vy + m[9] * vz + oy;
        pz[i] = m[2] * vx + m[6] * vy + m[10] * vz + oz;
      }
    }

    // 2. how far off is the phone's sense of distance? Take every reading that looks like floor
    //    (low, and flat compared with the reading above it). For each, r = how far below the camera
    //    it reads, as a share of the camera's real height above the floor: 1 if the reading is
    //    right, less if it reads short. Fit r = a + b * distance through the typical r of each
    //    distance slice. Until a first fit exists the lowest readings in each slice stand in for floor.
    histo.fill(0); sliceCount.fill(0);
    let nr = 0;
    if (oy > 0.1) {
      for (let r = 0, i = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++, i++) {
          const d = depth[i];
          if (!d || (c + r) % 2) continue;
          const k = Math.floor((d - D0) / DW);
          if (k < 0 || k >= DB) continue;
          const share = 1 - py[i] / oy;
          if (share < R0 || share >= R0 + RB * RW) continue;
          const j = r > 0 && depth[i - cols] ? i - cols : c > 0 && depth[i - 1] ? i - 1 : -1; // a neighbour to compare with
          if (j >= 0 && Math.abs(py[i] - py[j]) > 0.015 + 0.25 * Math.hypot(px[i] - px[j], pz[i] - pz[j])) continue; // steep: the side of something
          if (state.scaleKnown) {
            const q = fit.a + fit.b * d, yNow = oy * (1 - share / (q > 0.55 ? q : 0.55)), band = 0.03 + 0.025 * d;
            if (yNow > band || yNow < -band) continue; // not floor-ish
          }
          histo[k * RB + Math.floor((share - R0) / RW)]++; sliceCount[k]++; nr++;
        }
      }
    }
    state.lastFloor = nr;
    {
      // typical r per slice: the middle value once floor can be told apart, the lower quarter of readings before that
      const want = state.scaleKnown ? 0.5 : 0.75;
      let sw = 0, sd = 0, sr = 0, sdd = 0, sdr = 0, slices = 0, dMin = 9, dMax = 0;
      for (let k = 0; k < DB; k++) {
        const total = sliceCount[k];
        if (total < 12) continue;
        let run = 0, share = 1;
        for (let b = 0; b < RB; b++) { const q = histo[k * RB + b]; if (run + q >= total * want) { share = R0 + (b + (q ? (total * want - run) / q : 0.5)) * RW; break; } run += q; }
        const d = D0 + (k + 0.5) * DW, w = Math.min(total, 150);
        if (share < 0.9 - 0.07 * d) continue; // too far above where any phone would put the floor: a bed, a seat, a table top
        sw += w; sd += w * d; sr += w * share; sdd += w * d * d; sdr += w * d * share; slices++;
        if (d < dMin) dMin = d; if (d > dMax) dMax = d;
      }
      if (slices >= 1 && sw >= 30) {
        let a, b = fit.b;
        const spread = sw * sdd - sd * sd;
        if (slices >= 3 && dMax - dMin >= 0.55 && spread > 1e-6) { // enough range of distances to tell a slope
          b = Math.min(0.06, Math.max(-0.2, (sw * sdr - sd * sr) / spread));
          a = (sr - b * sd) / sw;
        } else a = (sr - b * sd) / sw; // only one distance in view: keep the slope, move the level
        a = Math.min(1.3, Math.max(0.75, a));
        const rate = state.scaleKnown ? 0.2 : 1;
        fit.a += (a - fit.a) * rate; fit.b += (b - fit.b) * rate;
        state.scaleKnown = true;
      }
      state.scale = correct(1.5) / 1.5; state.scale1 = correct(1); state.scale2 = correct(2) / 2;
    }

    // 3. drop "in-between" readings (the blur between a near thing and what is behind it). For the
    //    rest, note the tallest reading at each map point, and walk back along each sight line:
    //    anything remembered as taller than the line where it passes has been seen through.
    touchedCount = 0;
    let used = 0;
    const touch = (idx) => {
      if (frameMax[idx] !== -Infinity || frameClear[idx] !== Infinity || frameAbove[idx]) return;
      if (touchedCount === touched.length) { const bigger = new Int32Array(touched.length * 2); bigger.set(touched); touched = bigger; }
      touched[touchedCount++] = idx;
    };
    const lineTop = top + 0.03;
    for (let r = 0, i = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++, i++) {
        const d = depth[i];
        if (!d) continue;
        let near = d, far = d, k;
        if (c > 0 && (k = depth[i - 1])) { if (k < near) near = k; if (k > far) far = k; }
        if (c < cols - 1 && (k = depth[i + 1])) { if (k < near) near = k; if (k > far) far = k; }
        if (r > 0 && (k = depth[i - cols])) { if (k < near) near = k; if (k > far) far = k; }
        if (r < rows - 1 && (k = depth[i + cols])) { if (k < near) near = k; if (k > far) far = k; }
        const gap = 0.06 * d + 0.03;
        if (d - near > gap && far - d > gap) continue;

        const q = fit.a + fit.b * d, s = 1 / (q > 0.55 ? q : 0.55); // this reading's own correction
        const dx = (px[i] - ox) * s, dy = (py[i] - oy) * s, dz = (pz[i] - oz) * s; // camera to the corrected point
        const y = oy + dy;
        if (y < -0.25) continue; // nonsense below the floor
        const dTrue = d * s, reach = dTrue > NEAR ? dTrue / NEAR : 1; // how much less a reading from this far away is worth

        if (y <= lineTop) {
          const idx = index(ox + dx, oz + dz);
          if (idx >= 0) {
            used++; touch(idx);
            if (y > frameMax[idx]) frameMax[idx] = y;
            const sees = minHeight * reach, w = Math.min(2, Math.max(0.4, 1.5 / dTrue));
            if (y >= sees) frameHit[idx] = 1;
            if (sees < frameSees[idx]) frameSees[idx] = sees;
            if (w > frameWeight[idx]) frameWeight[idx] = w;
          }
        } else if (y <= lineTop + 0.3) { // just above the band: shows whether what is below carries on up
          const idx = index(ox + dx, oz + dz);
          if (idx >= 0) { touch(idx); frameAbove[idx] = 1; }
        }

        // the sight line, from where it dips into the band the car lives in to just short of the point it hit
        const flat = Math.hypot(dx, dz);
        if (flat < cell) continue;
        const stepT = cell / flat, doubt = SEE_THROUGH * (reach - 1); // far sight lines are given less say
        let t = dy < 0 ? (lineTop - oy) / dy : oy <= lineTop ? 0 : 2;
        if (t < 0) t = 0;
        const tEnd = 1 - Math.max(1.2 * cell, 0.025 * dTrue) / flat; // stop short of the hit: its own reading is not exact
        for (; t < tEnd; t += stepT) {
          const idx = index(ox + dx * t, oz + dz * t);
          if (idx < 0) continue;
          const ly = oy + dy * t + doubt;
          if (raw[idx] > ly + COMMIT_STEP && ly < frameClear[idx]) { touch(idx); frameClear[idx] = ly; }
        }
      }
    }
    state.lastUsed = used;
    state.frames++;
    const forget = (idx) => { frameMax[idx] = -Infinity; frameClear[idx] = Infinity; frameAbove[idx] = 0; frameHit[idx] = 0; frameWeight[idx] = 0; frameSees[idx] = Infinity; };
    if (!state.scaleKnown) { // no floor in view yet: cannot trust heights, so learn nothing this frame
      for (let t = 0; t < touchedCount; t++) forget(touched[t]);
      return;
    }

    // 4. fold this frame into what is remembered
    const next = state.version + 1;
    let changed = false;
    const mark = (idx) => { changed = true; tileVersion[Math.floor((idx % n) / TILE) + Math.floor(Math.floor(idx / n) / TILE) * tn] = next; };
    for (let t = 0; t < touchedCount; t++) {
      const idx = touched[t], seen = frameMax[idx], clear = frameClear[idx], above = frameAbove[idx], hit = frameHit[idx], w = frameWeight[idx] || 1, sees = frameSees[idx];
      forget(idx);
      let gone = false;
      if (hit) { // something stands here
        const h = seen < top ? seen : top;
        if (hits[idx] <= 0) raw[idx] = h;
        else if (h > raw[idx]) raw[idx] += (h - raw[idx]) * 0.5;
        else if (clear < raw[idx] - COMMIT_STEP) raw[idx] += (Math.max(h, clear) - raw[idx]) * 0.5; // reads lower, and seen through above it: two signs agree
        hits[idx] = Math.min(HIT_MAX, hits[idx] + w);
      } else if ((seen > -Infinity && raw[idx] >= sees) || clear < minHeight) {
        // floor seen here by readings good enough to have shown what is remembered, or a sight line passed at floor level
        if (hits[idx] > 0) { hits[idx] -= seen > -Infinity ? Math.max(w, 0.5) : 1; gone = hits[idx] <= 0; }
      } else if (hits[idx] > 0 && clear < raw[idx] - SEE_THROUGH) { // seen through part of the way down: shorter than remembered
        raw[idx] += (clear - raw[idx]) * 0.5;
      }
      // carries on above the band? Needs the band filled to the top and readings just above it, twice over.
      if (above && seen >= top - 0.04) { if (tallHits[idx] < 4) tallHits[idx]++; }
      else if (gone || raw[idx] < top - 0.06) tallHits[idx] = 0;
      const isTall = tallHits[idx] >= 2 ? 1 : 0;
      if (isTall !== tall[idx] && !gone) { tall[idx] = isTall; if (solid[idx]) mark(idx); }
      if (gone) {
        raw[idx] = 0; tall[idx] = 0; hits[idx] = 0;
        if (solid[idx]) { solid[idx] = 0; state.solidCount--; committed[idx] = 0; mark(idx); }
      } else if (!solid[idx] && hits[idx] >= HIT_ON) { solid[idx] = 1; state.solidCount++; committed[idx] = raw[idx]; mark(idx); }
      else if (solid[idx] && Math.abs(raw[idx] - committed[idx]) > COMMIT_STEP) { committed[idx] = raw[idx]; mark(idx); }
    }
    if (changed) state.version = next;
  }

  // Height of whatever stands at (x, z): 0 for floor or unknown.
  function heightAt(x, z) { const idx = index(x, z); return idx < 0 ? 0 : committed[idx]; }

  // Call fn(x, z, height, tall) for every solid point within `radius` of (cx, cz).
  function forEachSolid(cx, cz, radius, fn) {
    const i0 = Math.max(0, Math.floor((cx - radius) / cell) - wi), i1 = Math.min(n - 1, Math.ceil((cx + radius) / cell) - wi);
    const j0 = Math.max(0, Math.floor((cz - radius) / cell) - wj), j1 = Math.min(n - 1, Math.ceil((cz + radius) / cell) - wj);
    const r2 = radius * radius;
    for (let j = j0; j <= j1; j++) {
      const z = (wj + j) * cell, dz = z - cz;
      for (let i = i0; i <= i1; i++) {
        const idx = i + j * n;
        if (!solid[idx]) continue;
        const x = (wi + i) * cell, dx = x - cx;
        if (dx * dx + dz * dz <= r2) fn(x, z, committed[idx], tall[idx] === 1);
      }
    }
  }

  return {
    n, cell, size: (n - 1) * cell, top, committed, solid, tall, state, fit, correct, index, clear, addDepthFrame, heightAt, forEachSolid, changedSince, follow, cellOf,
    // By lattice position (see the top of this file): 0 / false for floor, unknown, or outside the window.
    heightAtCell(ci, cj) { const k = at(ci, cj); return k < 0 ? 0 : committed[k]; },
    tallAtCell(ci, cj) { const k = at(ci, cj); return k >= 0 && tall[k] === 1; },
    get centre() { return { x: (wi + mid) * cell, z: (wj + mid) * cell }; },
    get minHeight() { return minHeight; },
    // Changing what counts as "something" makes what was learned under the old rule unreliable: start again.
    setMinHeight(v) { if (v !== minHeight) { minHeight = v; clear(); } },
  };
}
