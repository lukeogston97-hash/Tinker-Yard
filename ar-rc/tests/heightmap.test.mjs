// The map of real objects, fed by a pretend depth camera (see fakeDepth.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHeightMap } from '../../site/ar/js/world/heightmap.js';
import { mulberry32 } from '../../site/ar/js/world/rockgen.js';
import { makeScene, perspective, lookAt, PHONE as PROJ, scan as scanWith, LUKES_PHONE, readsLike } from './fakeDepth.mjs';

const SHOEBOX = { min: [0.3, 0, 0.8], max: [0.5, 0.12, 1.1] }; // 20 x 12 x 30 cm, ahead and to the left
const scan = (map, camera, frames, o = {}) => scanWith(map, camera, frames, { rand: mulberry32(5), ...o });
const solidNear = (map, x, z, r) => { let k = 0, tallest = 0; map.forEachSolid(x, z, r, (px, pz, h) => { k++; tallest = Math.max(tallest, h); }); return { k, tallest }; };

test('an empty floor stays empty', () => {
  const map = createHeightMap();
  scan(map, makeScene([]), 30);
  assert.equal(map.state.solidCount, 0);
  assert.ok(Math.abs(map.state.scale - 1) < 0.005, `scale ${map.state.scale}`);
});

test('a shoebox on the floor shows up where it is, as tall as it is', () => {
  const map = createHeightMap();
  scan(map, makeScene([SHOEBOX]), 30);
  const box = solidNear(map, 0.4, 0.95, 0.12);
  assert.ok(box.k > 20, `only ${box.k} solid points on the box`);
  assert.ok(Math.abs(box.tallest - 0.12) < 0.015, `height ${box.tallest}`);
  assert.ok(Math.abs(map.heightAt(0.4, 0.95) - 0.12) < 0.015, `middle of the box reads ${map.heightAt(0.4, 0.95)}`);
  // and nothing anywhere else
  let stray = 0;
  map.forEachSolid(0, 0, 5, (x, z) => { if (x < 0.26 || x > 0.54 || z < 0.76 || z > 1.14) stray++; });
  assert.equal(stray, 0, `${stray} solid points away from the box`);
  assert.equal(map.heightAt(-0.5, 0.5), 0);
});

test('a wall is a wall, but only as tall as the car can reach', () => {
  const map = createHeightMap();
  scan(map, makeScene([{ min: [-3, 0, 1.6], max: [3, 2.4, 1.8] }]), 30, { target: [0, 0, 1.5] });
  // only the face of the wall can be seen, so it maps as a line of points along z = 1.6
  let onFace = 0, tallest = 0, elsewhere = 0;
  map.forEachSolid(0, 1.6, 0.6, (x, z, h) => { if (Math.abs(z - 1.6) < 0.03) { onFace++; tallest = Math.max(tallest, h); } else elsewhere++; });
  assert.ok(onFace > 30, `only ${onFace} solid points along the wall`);
  assert.ok(Math.abs(tallest - map.top) < 0.02, `wall height ${tallest}`);
  assert.equal(elsewhere, 0, 'nothing in front of the wall');
  assert.equal(solidNear(map, 0, 1.0, 0.3).k, 0, 'floor in front of the wall is clear');
});

test('a wall is marked tall, a box is not, and a chair leg is', () => {
  const map = createHeightMap();
  const things = [{ min: [-3, 0, 1.6], max: [3, 2.4, 1.8] }, { min: [0.3, 0, 0.8], max: [0.5, 0.12, 1.1] }, { min: [-0.5, 0, 0.9], max: [-0.46, 0.45, 0.94] }, { min: [-0.9, 0.45, 0.5], max: [-0.4, 0.5, 1.0] }];
  scan(map, makeScene(things), 40, { target: [0, 0, 1.2] });
  let wallTall = 0, wallAll = 0, boxTall = 0, legTall = 0, underSeat = 0;
  map.forEachSolid(0, 1.6, 0.6, (x, z, h, tall) => { if (Math.abs(z - 1.6) < 0.03) { wallAll++; if (tall) wallTall++; } });
  map.forEachSolid(0.4, 0.95, 0.2, (x, z, h, tall) => { if (tall) boxTall++; });
  map.forEachSolid(-0.48, 0.92, 0.05, (x, z, h, tall) => { if (tall) legTall++; });
  map.forEachSolid(-0.75, 0.7, 0.12, () => { underSeat++; });
  assert.ok(wallAll > 30 && wallTall > wallAll * 0.8, `${wallTall} of ${wallAll} wall points marked tall`);
  assert.equal(boxTall, 0, 'a 12 cm box is not tall');
  assert.ok(legTall >= 1, 'the chair leg is tall');
  assert.equal(underSeat, 0, 'under the chair seat is clear');
});

test('a wall keeps its height when only its foot is in shot', () => {
  const map = createHeightMap();
  const wall = makeScene([{ min: [-3, 0, 1.6], max: [3, 2.4, 1.8] }]);
  scan(map, wall, 30, { target: [0, 0, 1.5] });
  const heightAlong = () => { let lowest = 1, k = 0; map.forEachSolid(0, 1.6, 0.4, (x, z, h) => { if (Math.abs(z - 1.6) < 0.03) { k++; lowest = Math.min(lowest, h); } }); return { k, lowest }; };
  assert.ok(heightAlong().lowest > map.top - 0.02);
  // now film the floor in front of it: the wall is at the top edge of the picture, cut off low down
  scan(map, wall, 40, { target: [0, 0, 0.9], eye: [0, 1.3, 0.3], wobble: 0.02 });
  const after = heightAlong();
  assert.ok(after.k > 20, `${after.k} wall points left`);
  assert.ok(after.lowest > map.top - 0.02, `wall shrank to ${after.lowest}`);
});

test('a tall box swapped for a short one comes down to the new height', () => {
  const map = createHeightMap();
  scan(map, makeScene([{ min: [0.2, 0, 0.8], max: [0.6, 0.25, 1.2] }]), 30);
  assert.ok(Math.abs(map.heightAt(0.4, 1.0) - 0.25) < 0.02, `tall box reads ${map.heightAt(0.4, 1.0)}`);
  scan(map, makeScene([{ min: [0.2, 0, 0.8], max: [0.6, 0.08, 1.2] }]), 40, { eye: [0.3, 1.0, 0.1], target: [0.4, 0, 1.0] }); // a closer look
  // it can only come down as far as the phone has seen through, so allow a few centimetres over
  assert.ok(map.heightAt(0.4, 1.0) > 0.07 && map.heightAt(0.4, 1.0) < 0.135, `short box reads ${map.heightAt(0.4, 1.0)}`);
});

test('a table top is ignored so the car can go under it', () => {
  const map = createHeightMap();
  const table = [{ min: [-0.4, 0.7, 0.6], max: [0.4, 0.74, 1.4] }]; // a slab floating at table height
  scan(map, makeScene(table), 30, { target: [0, 0, 1.0] });
  assert.equal(map.state.solidCount, 0);
});

test('when the box is taken away the map lets go of it', () => {
  const map = createHeightMap();
  scan(map, makeScene([SHOEBOX]), 30);
  assert.ok(solidNear(map, 0.4, 0.95, 0.12).k > 20);
  const before = map.state.version;
  scan(map, makeScene([]), 60); // from two metres away it takes a few seconds to be sure
  assert.equal(solidNear(map, 0.4, 0.95, 0.2).k, 0);
  assert.equal(map.state.solidCount, 0);
  assert.ok(map.state.version > before, 'consumers were told');
  // from close up it is quick
  const near = { eye: [0.3, 1.0, 0.1], target: [0.4, 0, 1.0] };
  scan(map, makeScene([SHOEBOX]), 10, near);
  assert.ok(solidNear(map, 0.4, 0.95, 0.12).k > 20, 'a close look puts it back at once');
  scan(map, makeScene([]), 15, near);
  assert.equal(map.state.solidCount, 0, 'and a close look clears it at once');
});

test('a phone that reads 6% long and 1.5 cm noisy still gives a clean floor and the right box', () => {
  const map = createHeightMap();
  const rand = mulberry32(9);
  scan(map, makeScene([SHOEBOX], { scale: 1.06, noise: 0.015, rand }), 40);
  assert.ok(Math.abs(map.state.scale - 1 / 1.06) < 0.01, `learned scale ${map.state.scale}`);
  const box = solidNear(map, 0.4, 0.95, 0.14);
  assert.ok(box.k > 15, `only ${box.k} solid points on the box`);
  assert.ok(Math.abs(box.tallest - 0.12) < 0.035, `height ${box.tallest}`);
  let stray = 0;
  map.forEachSolid(0, 0, 5, (x, z) => { if (x < 0.22 || x > 0.58 || z < 0.72 || z > 1.18) stray++; });
  assert.ok(stray <= 2, `${stray} phantom points on the open floor`);
});

test('a phone that reads 10% short is corrected too', () => {
  const map = createHeightMap();
  scan(map, makeScene([SHOEBOX], { scale: 0.9 }), 30);
  assert.ok(Math.abs(map.state.scale - 1 / 0.9) < 0.01, `learned scale ${map.state.scale}`);
  assert.ok(Math.abs(map.heightAt(0.4, 0.95) - 0.12) < 0.02, `box reads ${map.heightAt(0.4, 0.95)}`);
});

test('nothing is learned until the floor has been seen', () => {
  const map = createHeightMap();
  // looking straight ahead at a far wall: no floor in view
  const camera = makeScene([{ min: [-3, 0, 2], max: [3, 3, 2.2] }]);
  const m = lookAt([0, 1.3, 0], [0, 1.3, 2]);
  const narrow = perspective(30, 9 / 19.5);
  for (let f = 0; f < 10; f++) map.addDepthFrame({ depthAt: camera(m, narrow), proj: narrow, gameFromView: m });
  assert.equal(map.state.scaleKnown, false);
  assert.equal(map.state.solidCount, 0);
});

test('clear forgets everything', () => {
  const map = createHeightMap();
  scan(map, makeScene([SHOEBOX]), 30);
  map.clear();
  assert.equal(map.state.solidCount, 0);
  assert.equal(map.heightAt(0.4, 0.95), 0);
  assert.equal(map.state.scaleKnown, false);
});

test('one frame costs little', () => {
  const map = createHeightMap();
  const camera = makeScene([SHOEBOX]);
  const m = lookAt([0, 1.3, -0.9], [0.2, 0, 0.9]);
  // precompute the readings so only the map's own work is timed
  const cols = 60, rows = 106, grid = new Float32Array(cols * rows), at = camera(m, PROJ);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) grid[c + r * cols] = at((c + 0.5) / cols, (r + 0.5) / rows);
  const depthAt = (u, v) => grid[Math.floor(u * cols) + Math.floor(v * rows) * cols];
  for (let f = 0; f < 5; f++) map.addDepthFrame({ depthAt, proj: PROJ, gameFromView: m });
  const t0 = performance.now();
  for (let f = 0; f < 50; f++) map.addDepthFrame({ depthAt, proj: PROJ, gameFromView: m });
  const ms = (performance.now() - t0) / 50;
  assert.ok(ms < 10, `${ms.toFixed(2)} ms per frame`); // about 1.5 ms on a quiet machine; this only guards against something silly
});

test('the map travels with the car and keeps what is still in reach', () => {
  const map = createHeightMap();
  scan(map, makeScene([SHOEBOX]), 30);
  const before = map.heightAt(0.4, 0.95), count = map.state.solidCount;
  assert.ok(before > 0.1);
  assert.equal(map.follow(0.5, 0.2), false, 'a short move does nothing');
  assert.equal(map.follow(1.5, 0), true, 'a long one slides the map');
  assert.equal(map.heightAt(0.4, 0.95), before, 'the box is still where it was');
  assert.equal(map.state.solidCount, count);
  assert.ok(Math.abs(map.centre.x - 1.5) < 0.02);
  let k = 0; map.forEachSolid(0.4, 0.95, 0.2, (x, z) => { k++; assert.ok(x > 0.26 && x < 0.54 && z > 0.76 && z < 1.14); });
  assert.ok(k > 20);
});

test('what scrolls out of reach is forgotten, and new ground is learned on arrival', () => {
  const map = createHeightMap();
  scan(map, makeScene([SHOEBOX]), 30);
  assert.equal(map.follow(9, 0), true);
  assert.equal(map.state.solidCount, 0);
  assert.equal(map.heightAt(0.4, 0.95), 0);
  const far = { min: [9.3, 0, 0.8], max: [9.5, 0.12, 1.1] };
  scan(map, makeScene([far]), 30, { eye: [9, 1.3, -0.9], target: [9.2, 0, 0.9] });
  assert.ok(Math.abs(map.heightAt(9.4, 0.95) - 0.12) < 0.015, `far box reads ${map.heightAt(9.4, 0.95)}`);
  assert.equal(map.changedSince(0, 9.4, 0.95, 0.3), true);
});

test("Luke's phone: reads short and shorter with distance, yet the floor stays clean and things stay put", () => {
  const map = createHeightMap();
  const rand = mulberry32(21);
  const things = [SHOEBOX, { min: [-3, 0, 1.9], max: [3, 2.4, 2.1] }];
  const phone = { distort: readsLike(LUKES_PHONE), noise: 0.006, noiseGrows: true, rand };
  scan(map, makeScene(things, phone), 40, { eye: [0, 1.45, -0.6], target: [0.2, 0, 1.0] });
  assert.ok(Math.abs(map.fit.a - LUKES_PHONE.a) < 0.03 && Math.abs(map.fit.b - LUKES_PHONE.b) < 0.03, `fitted a ${map.fit.a}, b ${map.fit.b}`);
  assert.ok(Math.abs(map.correct(1.794) - 2) < 0.04, `a reading of 1.79 m is taken as ${map.correct(1.794)} m (really 2 m)`);
  const box = solidNear(map, 0.4, 0.95, 0.14);
  assert.ok(box.k > 15 && Math.abs(box.tallest - 0.12) < 0.035, `box: ${box.k} points, ${box.tallest} m tall`);
  let wall = 0, stray = 0;
  map.forEachSolid(0, 1, 3, (x, z) => { if (Math.abs(z - 1.9) < 0.07) wall++; else if (x < 0.2 || x > 0.6 || z < 0.7 || z > 1.2) stray++; });
  assert.ok(wall > 30, `only ${wall} points along the wall`);
  assert.ok(stray <= 3, `${stray} false points on bare floor`);
});

test('without the correction the same phone would cover the floor in false points', () => {
  // the old way: one overall factor. Kept as a reminder of what the recording showed (6,939 points on a clear floor).
  const far = makeScene([], { distort: readsLike(LUKES_PHONE) })(lookAt([0, 1.45, -0.6], [0, 0, 1.6]), PROJ);
  const m = lookAt([0, 1.45, -0.6], [0, 0, 1.6]);
  const d = far(0.5, 0.35); // a reading well up the picture: floor about 2.5 m away
  const vy = (d * (1 - 2 * 0.35)) / PROJ[5], y = m[1] * 0 + m[5] * vy + m[9] * -d + m[13];
  assert.ok(y > 0.12, `uncorrected, that bit of floor reads ${y.toFixed(2)} m up`);
});

test('small things need a close look; big things are believed from across the room', () => {
  const plank = { min: [-0.6, 0, 0.8], max: [0.6, 0.05, 0.95] }, crate = { min: [0.8, 0, 0.8], max: [1.2, 0.25, 1.2] };
  const map = createHeightMap();
  scan(map, makeScene([plank, crate]), 30, { eye: [0.3, 1.4, -1.6], target: [0.4, 0, 0.9] }); // from about 2.9 m
  assert.equal(map.heightAt(0, 0.87), 0, 'the 5 cm plank is not believed from there');
  assert.ok(map.heightAt(1.0, 1.0) > 0.2, `the crate is: ${map.heightAt(1.0, 1.0)}`);
  scan(map, makeScene([plank, crate]), 12, { eye: [0, 0.9, 0.1], target: [0, 0, 0.9] }); // walk up to it
  assert.ok(Math.abs(map.heightAt(0, 0.87) - 0.05) < 0.012, `close up the plank reads ${map.heightAt(0, 0.87)}`);
  scan(map, makeScene([plank, crate]), 40, { eye: [0.3, 1.4, -1.6], target: [0.4, 0, 0.9] }); // step back again
  assert.ok(map.heightAt(0, 0.87) > 0.03, 'and stepping back does not wipe it');
});

test('a bed filling the view is never taken for the floor', () => {
  const bed = { min: [-1, 0, 0.3], max: [1, 0.5, 2.3] };
  const map = createHeightMap();
  scan(map, makeScene([bed]), 10, { eye: [0, 1.4, -0.3], target: [0, 0.5, 1.2] }); // nothing but bed in view
  assert.equal(map.state.scaleKnown, false, 'a flat top half a metre up is not a floor');
  assert.equal(map.state.solidCount, 0);
  scan(map, makeScene([bed]), 12, { eye: [0, 1.4, -1.6], target: [0, 0, -0.3] }); // now the floor in front of it
  assert.ok(map.state.scaleKnown && Math.abs(map.state.scale - 1) < 0.01, `scale ${map.state.scale}`);
  scan(map, makeScene([bed]), 20, { eye: [0, 1.4, -1.2], target: [0, 0.2, 0.5] }); // and back to the bed
  assert.ok(Math.abs(map.state.scale - 1) < 0.01, `looking at the bed again moved the scale to ${map.state.scale}`);
  const edge = solidNear(map, 0, 0.3, 0.1);
  assert.ok(edge.k > 5 && edge.tallest > 0.28, `the side of the bed: ${edge.k} points, ${edge.tallest} m`);
});
