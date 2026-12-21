// Reading the phone's depth picture directly, and the checks that guard it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDepthReader } from '../../site/ar/js/ar/depthReader.js';

// A depth picture the way a browser hands it over. truth(u, v) is the real distance at a view position.
// sideways: stored a quarter turn round, as 16-bit millimetres (what an upright Android phone gives).
function fakeDepth(truth, { sideways = false, w = 40, h = 70 } = {}) {
  const W = sideways ? h : w, H = sideways ? w : h;
  const matrix = sideways ? [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const store = sideways ? new Uint16Array(W * H) : new Float32Array(W * H);
  for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) {
    const nx = (col + 0.5) / W, ny = (row + 0.5) / H;
    const u = sideways ? 1 - ny : nx, v = sideways ? nx : ny;
    store[col + row * W] = sideways ? Math.round(truth(u, v) * 1000) : truth(u, v);
  }
  const k = sideways ? 0.001 : 1;
  return {
    width: W, height: H, rawValueToMeters: k, data: store.buffer, normDepthBufferFromNormView: { matrix: new Float32Array(matrix) },
    // what Chrome does (xr_cpu_depth_information.cc)
    getDepthInMeters(x, y) {
      if (x < 0 || x > 1 || y < 0 || y > 1) throw new RangeError('out of range');
      const nx = matrix[0] * x + matrix[4] * y + matrix[12], ny = matrix[1] * x + matrix[5] * y + matrix[13];
      const c = Math.min(W - 1, Math.max(0, Math.trunc(nx * W))), r = Math.min(H - 1, Math.max(0, Math.trunc(ny * H)));
      return store[c + r * W] * k;
    },
    format: sideways ? 'luminance-alpha' : 'float32',
  };
}
const scene = (u, v) => 0.6 + 1.5 * v + 0.4 * u + (u > 0.5 && v > 0.5 ? -0.3 : 0); // a slope with a nearer block in one corner

for (const sideways of [false, true]) {
  test(`${sideways ? 'sideways 16-bit' : 'plain float'} depth: direct reads are trusted after three matching frames, and match everywhere`, () => {
    const reader = createDepthReader();
    for (let f = 0; f < 3; f++) { const d = fakeDepth(scene, { sideways }); assert.equal(reader.fast, false); reader.begin(d, d.format); }
    assert.equal(reader.fast, true);
    assert.equal(reader.mode, 'direct');
    const d = fakeDepth(scene, { sideways }); reader.begin(d, d.format);
    let worst = 0;
    for (let v = 0.005; v < 1; v += 0.0131) for (let u = 0.005; u < 1; u += 0.0173) worst = Math.max(worst, Math.abs(reader.at(u, v) - d.getDepthInMeters(u, v)));
    assert.ok(worst < 1e-6, `worst difference ${worst} m`);
    assert.ok(Math.abs(reader.at(0.25, 0.25) - scene(0.25, 0.25)) < 0.05, 'and the numbers are the scene');
  });
}

test('if the raw numbers do not match the browser, it stays on the browser lookup', () => {
  const reader = createDepthReader();
  const d = fakeDepth(scene, { sideways: true });
  d.normDepthBufferFromNormView = { matrix: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }; // lies about which way round it is
  for (let f = 0; f < 5; f++) reader.begin(d, d.format);
  assert.equal(reader.fast, false);
  assert.match(reader.mode, /^browser lookup/);
  assert.equal(reader.at(0.3, 0.7), d.getDepthInMeters(0.3, 0.7)); // still right, the slow way
});

test('an unexpected buffer size is not read directly', () => {
  const reader = createDepthReader();
  const d = fakeDepth(scene);
  d.data = new ArrayBuffer(123);
  reader.begin(d, 'float32');
  assert.equal(reader.fast, false);
  assert.equal(reader.at(0.5, 0.5), d.getDepthInMeters(0.5, 0.5));
});

test('edge positions never read outside the picture', () => {
  const reader = createDepthReader();
  for (let f = 0; f < 4; f++) { const d = fakeDepth(scene, { sideways: true }); reader.begin(d, d.format); }
  for (const [u, v] of [[0, 0], [1, 1], [0, 1], [1, 0], [0.9999, 0.9999]]) assert.ok(Number.isFinite(reader.at(u, v)) && reader.at(u, v) > 0, `at ${u},${v}`);
});
