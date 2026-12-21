// Reads the phone's depth picture (WebXR "cpu-optimized" depth).
//
// The browser offers two ways in: a per-point lookup, getDepthInMeters(u, v), which is always
// right but slow to call thousands of times a frame, and the raw numbers behind it. This reads
// the raw numbers directly, but only after proving on a few frames that doing so gives what the
// browser's own lookup gives. If the two ever disagree it stays on the slow, certain way, and
// says so (menu, Phone check). No three.js and no DOM, so it runs in the Node tests too.
//
// (u, v) is a position in the camera view: u across from the left edge, v down from the top, 0..1.

const CHECK_FRAMES = 3; // frames in a row that must agree before the raw numbers are trusted
const GRID = 6; // check points per side

export function createDepthReader() {
  let direct = null; // null: still checking. true: raw reads proven. false: they disagreed, use the lookup
  let agreed = 0, why = '';
  let info = null, w = 0, h = 0, k = 1, m = null, u16 = null, f32 = null;

  const raw = (u, v) => {
    const nx = m[0] * u + m[4] * v + m[12], ny = m[1] * u + m[5] * v + m[13];
    let c = Math.floor(nx * w), r = Math.floor(ny * h);
    if (c < 0) c = 0; else if (c >= w) c = w - 1;
    if (r < 0) r = 0; else if (r >= h) r = h - 1;
    const i = c + r * w;
    return (f32 ? f32[i] : u16[i]) * k;
  };
  const lookup = (u, v) => info.getDepthInMeters(u < 0 ? 0 : u > 0.9999 ? 0.9999 : u, v < 0 ? 0 : v > 0.9999 ? 0.9999 : v);

  function check() {
    let same = 0, total = 0;
    for (let a = 0; a < GRID; a++) for (let b = 0; b < GRID; b++) {
      const u = 0.07 + (0.86 * a) / (GRID - 1), v = 0.07 + (0.86 * b) / (GRID - 1);
      const x = lookup(u, v), y = raw(u, v);
      total++;
      if (Math.abs(x - y) <= 0.002 + 0.001 * Math.abs(x)) same++;
    }
    // a point or two on the border between two readings may round the other way; more than that is a real difference
    if (same >= total * 0.9) { if (++agreed >= CHECK_FRAMES) direct = true; }
    else { direct = false; why = `${total - same} of ${total} check points differed`; }
  }

  // Call once per frame with the frame's depth information and the session's depthDataFormat.
  function begin(depthInfo, format) {
    info = depthInfo; w = depthInfo.width; h = depthInfo.height; k = depthInfo.rawValueToMeters;
    u16 = f32 = null;
    if (direct === false) return;
    try {
      m = depthInfo.normDepthBufferFromNormView.matrix;
      const bytes = depthInfo.data.byteLength, cells = w * h;
      if ((format === 'float32' || (!format && bytes === cells * 4)) && bytes === cells * 4) f32 = new Float32Array(depthInfo.data);
      else if (bytes === cells * 2) u16 = new Uint16Array(depthInfo.data);
      else { direct = false; why = `unexpected buffer (${bytes} bytes for ${w}x${h}, ${format})`; return; }
      if (direct === null) check();
    } catch (e) { direct = false; why = `${e?.name || 'error'}: ${e?.message || e}`; u16 = f32 = null; }
  }

  return {
    begin,
    // Distance in metres along the camera's forward axis at (u, v). 0 means unknown.
    at: (u, v) => (direct === true && (u16 || f32) ? raw(u, v) : lookup(u, v)),
    get fast() { return direct === true; },
    get mode() { return direct === true ? 'direct' : direct === false ? `browser lookup (${why})` : 'checking'; },
    get width() { return w; }, get height() { return h; },
  };
}
