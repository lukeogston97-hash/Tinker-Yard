// Plays a test recording from Luke's phone (menu, Test recording) back through the real-object map,
// so the map can be studied and tuned on real rooms.
//   node tools/replay.mjs path/to/ar-recording.zip [outDir]
// Prints what the phone measured frame by frame and what the map made of it, and writes into outDir:
//   frame_NN.pgm   each depth picture as the camera saw it (upright, brighter = nearer)
//   map.json       the map points after the last frame, plus the ones the phone itself had
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { unzipStored } from '../../site/ar/js/util/zip.js';
import { createHeightMap } from '../../site/ar/js/world/heightmap.js';
import { createDepthReader } from '../../site/ar/js/ar/depthReader.js';

export function loadRecording(file) {
  const z = unzipStored(new Uint8Array(readFileSync(file)));
  const meta = JSON.parse(new TextDecoder().decode(z['meta.json']));
  return { meta, depth: z['depth.bin'] };
}

// Column-major 4x4 helpers. Poses are rigid (a turn and a shift), so the inverse is simple.
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const invRigid = (m) => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0,
  -(m[0] * m[12] + m[1] * m[13] + m[2] * m[14]), -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14]), -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14]), 1];

// A recorded frame, dressed up as the browser's depth information so the game's own reader can read it.
export function depthInfoFor(frame, depth, format) {
  const data = depth.slice(frame.offset, frame.offset + frame.bytes).buffer;
  const m = frame.norm, W = frame.w, H = frame.h, floats = format === 'float32';
  const store = floats ? new Float32Array(data) : new Uint16Array(data);
  return {
    width: W, height: H, rawValueToMeters: frame.k, data, normDepthBufferFromNormView: { matrix: m },
    getDepthInMeters(x, y) {
      const nx = m[0] * x + m[4] * y + m[12], ny = m[1] * x + m[5] * y + m[13];
      return store[Math.min(W - 1, Math.max(0, Math.trunc(nx * W))) + Math.min(H - 1, Math.max(0, Math.trunc(ny * H))) * W] * frame.k;
    },
  };
}

export function replay({ meta, depth }, { mapOptions = {}, rounds = 1, onFrame } = {}) {
  const format = meta.session?.depthDataFormat || (meta.frames[0] && meta.frames[0].bytes === meta.frames[0].w * meta.frames[0].h * 4 ? 'float32' : 'luminance-alpha');
  const map = createHeightMap({ minHeight: meta.map?.minHeight, ...mapOptions });
  const reader = createDepthReader();
  let jitter = 0.37;
  for (let round = 0; round < rounds; round++) for (const [i, f] of meta.frames.entries()) {
    const info = depthInfoFor(f, depth, format);
    reader.begin(info, format);
    const gameFromView = mul(invRigid(f.root), f.view);
    jitter = (jitter * 7.13 + 0.31) % 0.98;
    if (f.car) map.follow(f.car[0], f.car[2]); // the map's window travels with the car, as in the game
    map.addDepthFrame({ depthAt: reader.at, proj: f.proj, gameFromView, jitterU: jitter, jitterV: (jitter * 3.7) % 0.98 });
    if (onFrame) onFrame(i, f, info, reader, map, gameFromView);
  }
  return { map, reader, format };
}

if (process.argv[1] && process.argv[1].endsWith('replay.mjs')) {
  const file = process.argv[2], out = process.argv[3] || 'out/replay';
  if (!file) { console.log('usage: node tools/replay.mjs recording.zip [outDir]'); process.exit(1); }
  mkdirSync(out, { recursive: true });
  const rec = loadRecording(file), { meta } = rec;
  console.log(`recording: build ${meta.version} (${meta.built}), taken ${meta.when}, ${meta.frames.length} frames`);
  console.log(meta.phoneCheck.split('\n').map((l) => '  | ' + l).join('\n'));
  const cols = 90, rows = 160;
  const { map, reader, format } = replay(rec, {
    rounds: Number(process.env.ROUNDS || 1),
    onFrame(i, f, info, rd, mp, g) {
      const vals = []; let zero = 0;
      const pgm = new Uint8Array(cols * rows);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const d = rd.at((c + 0.5) / cols, (r + 0.5) / rows); if (d > 0.05) vals.push(d); else zero++; pgm[c + r * cols] = d > 0.05 ? Math.max(1, Math.min(255, Math.round(255 * (1 - (d - 0.2) / 4)))) : 0; }
      vals.sort((a, b) => a - b);
      writeFileSync(join(out, `frame_${String(i).padStart(2, '0')}.pgm`), Buffer.concat([Buffer.from(`P5\n${cols} ${rows}\n255\n`), Buffer.from(pgm)]));
      const q = (p) => (vals.length ? vals[Math.floor(p * (vals.length - 1))].toFixed(2) : 'n/a');
      console.log(`frame ${String(i).padStart(2)}: ${f.w}x${f.h} depth min/median/max ${q(0)}/${q(0.5)}/${q(1)} m, unknown ${(100 * zero / (cols * rows)).toFixed(0)}%, phone at height ${g[13].toFixed(2)} m, read ${rd.mode}, floor points ${mp.state.lastFloor}, fit a ${mp.fit.a.toFixed(3)} b ${mp.fit.b.toFixed(3)} (x${mp.state.scale1.toFixed(2)} at 1 m, x${mp.state.scale2.toFixed(2)} at 2 m), map ${mp.state.solidCount} points${f.car ? ', car ' + f.car.slice(0, 3).map((v) => v.toFixed(2)).join(' ') : ''}`);
    },
  });
  const pts = []; map.forEachSolid(0, 0, 9, (x, z, h, tall) => pts.push([+x.toFixed(3), +z.toFixed(3), +h.toFixed(3), tall ? 1 : 0]));
  writeFileSync(join(out, 'map.json'), JSON.stringify({ replayed: pts, onPhone: meta.map?.points || [], cameras: meta.frames.map((f) => { const g = mul(invRigid(f.root), f.view); return [g[12], g[13], g[14]]; }), cars: meta.frames.map((f) => f.car || null) }));
  console.log(`format ${format}. Replayed map: ${pts.length} points (the phone had ${meta.map?.points?.length ?? '?'}), correction ${map.state.scale.toFixed(3)} (phone ${meta.map?.state?.scale?.toFixed?.(3) ?? '?'}). Written to ${out}/`);
}
