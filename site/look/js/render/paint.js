// Paint on the ground: a piece of track with its edge lines, kerbs, start line and arrows.
// Built from a short description of the track (straights and turns), never drawn by hand,
// so the real track can be laid out the same way.
import * as THREE from 'three';

// Walk the description and return points along the middle of the track.
// from: { x, z, heading } with heading in degrees, 0 = north (up the screen), 90 = east.
// parts: ['straight', metres] or ['turn', radius, degrees] (positive turns right).
export function tracePath(from, parts, step = 0.2) {
  const pts = [];
  let x = from.x, z = from.z, h = THREE.MathUtils.degToRad(from.heading), s = 0;
  const push = (turning) => pts.push({ x, z, dx: Math.sin(h), dz: -Math.cos(h), s, turning });
  push(0);
  for (const part of parts) {
    if (part[0] === 'straight') {
      const n = Math.max(1, Math.round(part[1] / step)), d = part[1] / n;
      for (let i = 0; i < n; i++) { x += Math.sin(h) * d; z -= Math.cos(h) * d; s += d; push(0); }
    } else {
      const radius = part[1], sweep = THREE.MathUtils.degToRad(part[2]), dir = Math.sign(sweep);
      const n = Math.max(2, Math.round((radius * Math.abs(sweep)) / step)), dh = sweep / n, d = radius * Math.abs(dh);
      for (let i = 0; i < n; i++) {
        h += dh / 2; x += Math.sin(h) * d; z -= Math.cos(h) * d; h += dh / 2; s += d; push(dir);
      }
    }
  }
  return pts;
}

// A flat ribbon between two offsets from the middle line (metres to the right of travel).
function ribbon(pts, a, b, y, from = 0, to = pts.length - 1) {
  const pos = [], idx = [];
  for (let i = from; i <= to; i++) {
    const p = pts[i], rx = -p.dz, rz = p.dx; // unit vector to the right of travel
    pos.push(p.x + rx * a, y, p.z + rz * a, p.x + rx * b, y, p.z + rz * b);
    if (i > from) { const k = (i - from) * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function merge(list) {
  const pos = [], idx = [];
  for (const g of list) {
    const base = pos.length / 3, p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i));
    for (const i of g.getIndex().array) idx.push(base + i);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx); out.computeVertexNormals();
  return out;
}

function quad(p, alongA, alongB, a, b, y) { // a patch around point p: along the track and across it
  const rx = -p.dz, rz = p.dx, c = [];
  for (const [al, ac] of [[alongA, a], [alongA, b], [alongB, a], [alongB, b]]) c.push(p.x + p.dx * al + rx * ac, y, p.z + p.dz * al + rz * ac);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  return g;
}

export function createTrackPaint(track) {
  const pts = tracePath(track.from, track.parts);
  const w = track.width, half = w / 2;
  const at = (s) => pts.reduce((best, p) => (Math.abs(p.s - s) < Math.abs(best.s - s) ? p : best), pts[0]);
  const mats = {};
  const mat = (key) => (mats[key] ??= new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0 }));
  const group = new THREE.Group();
  const add = (geometry, key) => { const m = new THREE.Mesh(geometry, mat(key)); m.receiveShadow = true; group.add(m); };

  add(ribbon(pts, -half, half, 0.002), 'track');
  add(merge([ribbon(pts, -half + 0.05, -half + 0.12, 0.004), ribbon(pts, half - 0.12, half - 0.05, 0.004)]), 'line');

  // kerbs: blocks in two colours along both edges of every turn
  const kerb = [[], []];
  let run = null;
  const flush = (end) => {
    if (!run) return;
    const block = 0.3;
    for (let i = run.start, n = 0; i < end; n++) {
      let j = i; while (j < end && pts[j].s - pts[i].s < block) j++;
      for (const [a, b] of [[-half - 0.24, -half], [half, half + 0.24]]) kerb[n % 2].push(ribbon(pts, a, b, 0.006, i, j));
      i = j;
    }
    run = null;
  };
  pts.forEach((p, i) => { if (p.turning && !run) run = { start: Math.max(0, i - 1) }; if (!p.turning && run) flush(i); });
  flush(pts.length - 1);
  if (kerb[0].length) add(merge(kerb[0]), 'kerbA');
  if (kerb[1].length) add(merge(kerb[1]), 'kerbB');

  // start line: two rows of squares right across the track
  if (track.startAt != null) {
    const p = at(track.startAt), cell = w / Math.round(w / 0.14), dark = [], light = [];
    for (let row = 0; row < 2; row++) for (let c = 0; c * cell < w - 1e-6; c++) {
      ((row + c) % 2 ? dark : light).push(quad(p, row * cell - cell, row * cell, -half + c * cell, -half + (c + 1) * cell, 0.007));
    }
    add(merge(dark), 'dark'); add(merge(light), 'line');
  }

  // arrows down the middle, pointing the way round
  const arrows = [];
  for (const s of track.arrowsAt || []) {
    const p = at(s), rx = -p.dz, rz = p.dx, y = 0.005;
    const P = (al, ac) => [p.x + p.dx * al + rx * ac, y, p.z + p.dz * al + rz * ac];
    for (const side of [1, -1]) { // each arrow is a chevron: two slanted bars
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...P(0.34, 0), ...P(0.16, 0), ...P(0.0, side * 0.34), ...P(-0.18, side * 0.34)], 3));
      g.setIndex(side > 0 ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]);
      arrows.push(g);
    }
  }
  if (arrows.length) add(merge(arrows), 'line');

  function applyLook(look) {
    mat('track').color.set(look.track); mat('line').color.set(look.line);
    if (mats.kerbA) mats.kerbA.color.set(look.kerb[0]);
    if (mats.kerbB) mats.kerbB.color.set(look.kerb[1]);
    if (mats.dark) mats.dark.color.set(look.roles.trim);
  }

  return { group, pts, applyLook };
}
