// The sample yard for the look test: what stands where. Pure data, plus a few helpers that
// lay out rows, walls and stacks. x is east (right on screen), z is south (down the screen),
// yaw is in degrees, 0 facing south, 90 facing east. Metres.

const rad = (deg) => (deg * Math.PI) / 180;

const line = (kind, x0, z0, x1, z1, n, extra = {}) => Array.from({ length: n }, (_, i) => ({ kind, x: x0 + ((x1 - x0) * i) / (n - 1), z: z0 + ((z1 - z0) * i) / (n - 1), ...extra }));
// Tyres in a stack or pyramid are painted like a track's tyre wall: red, white, and plain black between.
const PAINT = [{ tyre: 'red' }, null, { tyre: 'white' }, null];
const stack = (kind, x, z, n, height, set) => Array.from({ length: n }, (_, i) => ({ kind, x, z, y: i * height, yaw: rad(i * 37), set, tint: PAINT[i % PAINT.length] }));
function wall(kind, x, z, cols, rows, size, set) {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ kind, x: x + (c - (cols - 1) / 2) * (size + 0.006), z, y: r * (size + 0.001), set });
  return out;
}
function triangle(kind, x, z, rows, gap, set) { // point of the triangle to the north
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c <= r; c++) out.push({ kind, x: x + (c - r / 2) * gap, z: z + r * gap * 0.866, set });
  return out;
}
function pyramid(kind, x, z, base, size, height, set) {
  const out = [];
  for (let level = 0; level < base; level++) for (let c = 0; c < base - level; c++) out.push({ kind, x: x + (c - (base - level - 1) / 2) * (size + 0.004), z, y: level * height, set, tint: PAINT[(level + c * 2) % PAINT.length] });
  return out;
}
// Things standing round the outside of a bend, facing along it. centre: [x, z]. angles in degrees, 0 = east, 90 = south.
const round = (kind, centre, radius, angles, extra = () => ({})) => angles.map((a, i) => ({
  kind, x: centre[0] + Math.cos(rad(a)) * radius, z: centre[1] + Math.sin(rad(a)) * radius, yaw: Math.atan2(-Math.cos(rad(a)), -Math.sin(rad(a))), ...extra(i),
}));

export const START = { x: 0, z: 0.2, yaw: 180 }; // where the car is set down, facing north

// A piece of race track: up the west side, round a right-hander, away to the east.
export const TRACK = {
  width: 2.0,
  from: { x: -2.2, z: 5.6, heading: 0 },
  parts: [['straight', 6.6], ['turn', 2.6, 90], ['straight', 4.4]],
  startAt: 2.6,
  arrowsAt: [0.9, 4.6, 6.1, 11.6, 13.4],
};
const BEND = [0.4, -1.0]; // the middle of that right-hander

// The leaderboard. width, height, lean and foot have to match BOARD in art/blender/build_models.py.
export const BOARD = {
  x: -4.55, z: 3.35, width: 2.0, height: 1.3, lean: 38, foot: 0.22,
  title: 'Top times', vehicle: 'Rock crawler', period: 'This week',
  rows: [['RBL', '0:36.84'], ['TIN', '0:37.10'], ['KER', '0:37.95'], ['YRD', '0:38.42'], ['AAA', '0:39.07']],
  note: 'Sample board. Real times arrive with online play.',
};

export const PROPS = [
  // a slalom between the start and the ramp
  ...line('cone', -0.7, 1.5, 1.9, 1.5, 5),
  // cones on the inside of the bend, barriers round the outside
  ...round('cone', BEND, 1.22, [205, 232, 258]),
  ...round('barrier', BEND, 4.1, [192, 207, 222, 237, 252, 267], (i) => (i % 2 ? { tint: { red: 'white' } } : {})),
  // the ramp, pointing east
  { kind: 'ramp', x: 1.25, z: 2.75, yaw: rad(90) },
  // knock-over corner: a wall of boxes, tyres, ten pins and a ball
  ...wall('carton', -0.1, 4.1, 5, 3, 0.14, 'wall'),
  ...stack('tyre', -0.95, 2.6, 3, 0.046, 'tyres-a'),
  ...stack('tyre', 0.95, 4.6, 4, 0.046, 'tyres-b'),
  ...pyramid('tyre', 2.05, 4.75, 3, 0.116, 0.046, 'tyres-c').map((t) => ({ ...t, yaw: 0 })),
  ...triangle('pin', 3.3, 3.5, 4, 0.13, 'pins'),
  { kind: 'ball', x: 3.3, z: 2.55 },
  // a small rock garden to the east, with a flag at each end of the line through it
  { kind: 'rock_slab', x: 2.25, z: 0.55, yaw: rad(20) },
  { kind: 'rock_slab', x: 2.95, z: 0.1, yaw: rad(-50) },
  { kind: 'rock_a', x: 3.45, z: 0.85, yaw: rad(70) },
  { kind: 'rock_b', x: 4.15, z: -0.1, yaw: rad(15) },
  { kind: 'rock_a', x: 2.75, z: -0.75, yaw: rad(200) },
  { kind: 'rock_c', x: 1.95, z: 0.05 }, { kind: 'rock_c', x: 2.6, z: 1.25, yaw: rad(90) }, { kind: 'rock_c', x: 3.55, z: 0.05, yaw: rad(40) },
  { kind: 'rock_c', x: 2.35, z: -0.25, yaw: rad(130) }, { kind: 'rock_c', x: 3.05, z: 1.0, yaw: rad(300) }, { kind: 'rock_c', x: 3.9, z: 1.15, yaw: rad(10) },
  { kind: 'flag', x: 1.55, z: 0.95, yaw: rad(90) }, { kind: 'flag', x: 4.75, z: 0.75, yaw: rad(90) },
  // something close to the car, to nudge straight away
  { kind: 'cone', x: 0.55, z: -0.35 }, { kind: 'carton', x: -0.6, z: -0.3, yaw: rad(20) },
  // trees at the edges
  { kind: 'tree', x: 5.2, z: -1.6 }, { kind: 'tree', x: -5.1, z: -0.4, yaw: rad(120) }, { kind: 'tree', x: 4.6, z: 5.6, yaw: rad(250) },
  // the leaderboard, beside the start line and facing the camera
  { kind: 'board', x: BOARD.x, z: BOARD.z, yaw: rad(180) },
];

export const MODELS = ['crawler', 'cone', 'tyre', 'carton', 'ramp', 'tree', 'pin', 'ball', 'flag', 'barrier', 'board', 'rock_a', 'rock_b', 'rock_c', 'rock_slab'];
