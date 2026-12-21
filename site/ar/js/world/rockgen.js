// Rock garden generator. Pure data, no three.js and no physics engine, so the same rocks
// (the same corner points) feed both the collision shapes and the meshes you see.
// Every rock is convex with a flat base, so what the tyres hit is exactly what is drawn.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One rock: `n` corner points on a lumpy ellipsoid, base cut flat at y = 0, top at y = h.
// w/d are the footprint (metres), h the height.
export function makeRockPoints(rand, w, h, d, n = 20, flatTop = 0) {
  const pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const cut = -0.25; // slice the sphere here to make the base
  for (let i = 0; i < n; i++) {
    let y = 1 - (i / (n - 1)) * (1 - cut + 0.15); // top to a little below the cut
    y = Math.max(y, cut);
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * golden + (rand() - 0.5) * 0.9;
    const r = 0.78 + rand() * 0.22;
    let py = y * r;
    if (y <= cut) py = cut;
    else if (flatTop > 0 && py > 1 - flatTop) py = 1 - flatTop; // slab: shave the crown off
    pts.push([Math.cos(a) * ring * r, py, Math.sin(a) * ring * r]);
  }
  // base ring, so the rock has a proper flat bottom whatever the random points did
  const base = Math.sqrt(1 - cut * cut);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.6, r = base * (0.85 + rand() * 0.15);
    pts.push([Math.cos(a) * r, cut, Math.sin(a) * r]);
  }
  let top = -Infinity;
  for (const p of pts) top = Math.max(top, p[1]);
  const out = new Float32Array(pts.length * 3);
  pts.forEach((p, i) => {
    out[i * 3] = p[0] * w * 0.5;
    out[i * 3 + 1] = ((p[1] - cut) / (top - cut)) * h;
    out[i * 3 + 2] = p[2] * d * 0.5;
  });
  return out;
}

const ROCK_TINTS = [0x7d756c, 0x6f6861, 0x8a8177, 0x645f59, 0x837868, 0x77706a];

// A compact crawl course laid out in front of the car.
// Local frame: car sits at the origin facing +Z; the course fills roughly z 0.32..1.25, x -0.42..0.42.
export function makeRockGarden(seed = 1) {
  const rand = mulberry32(seed);
  const R = (a, b) => a + rand() * (b - a);
  const rocks = [];
  const add = (x, z, w, h, d, o = {}) => rocks.push({
    points: makeRockPoints(rand, w, h, d, o.n ?? Math.round(R(16, 24)), o.flatTop ?? 0),
    x, z, yaw: R(0, Math.PI * 2), w, h, d, loose: !!o.loose,
    tint: ROCK_TINTS[Math.floor(rand() * ROCK_TINTS.length)],
  });

  // warm-up: low stones you can idle over
  for (let i = 0; i < 5; i++) add(R(-0.3, 0.3), R(0.34, 0.5), R(0.05, 0.09), R(0.014, 0.028), R(0.05, 0.09));
  // a flat slab to climb on to, and a step off the far side
  add(R(-0.12, 0.02), 0.66, 0.3, 0.042, 0.24, { flatTop: 0.35, n: 26 });
  // the pile: mid-sized rocks packed close enough to make continuous terrain
  for (let i = 0; i < 9; i++) add(R(-0.36, 0.36), R(0.58, 1.02), R(0.1, 0.17), R(0.035, 0.06), R(0.1, 0.17));
  // the big ones
  add(R(0.14, 0.3), R(0.78, 0.9), 0.2, 0.085, 0.18, { n: 24 });
  add(R(-0.32, -0.16), R(0.95, 1.1), 0.22, 0.075, 0.19, { n: 24 });
  add(R(-0.05, 0.1), R(1.08, 1.2), 0.17, 0.06, 0.16);
  // loose stones that roll and get shoved about
  for (let i = 0; i < 7; i++) add(R(-0.38, 0.38), R(0.36, 1.2), R(0.04, 0.06), R(0.028, 0.04), R(0.04, 0.06), { loose: true, n: 14 });
  return rocks;
}
