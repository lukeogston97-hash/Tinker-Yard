// Physical shape of everything that can be placed in a yard. The renderer has a
// matching builder per type (render/props.js). Shapes are plain data so the
// same definitions can run on the game server later.
// Local frame: Y up, origin on the ground at the object's footprint centre.

/**
 * @typedef {[number, number, number]} Vec3
 * @typedef {{ pos?: Vec3, rot?: Vec3 }} Placement  rot is Euler XYZ in radians
 * @typedef {(
 *   { kind: 'box', half: Vec3 } |
 *   { kind: 'cylinder', radius: number, halfHeight: number } |
 *   { kind: 'cone', radius: number, halfHeight: number } |
 *   { kind: 'ball', radius: number } |
 *   { kind: 'hull', points: number[] }
 * ) & Placement} Shape
 * @typedef {{
 *   label: string,
 *   surface: string,
 *   dynamic?: boolean,
 *   mass?: number,
 *   friction?: number,
 *   restitution?: number,
 *   shapes: (params: Record<string, any>) => Shape[],
 * }} PropType
 */

/** @param {number} w @param {number} h @param {number} d @param {Vec3} [pos] @returns {Shape} */
const box = (w, h, d, pos = [0, h / 2, 0]) => ({ kind: 'box', half: [w / 2, h / 2, d / 2], pos });

// The shed, in its own frame: the roller door is in the wall at z = -2.2 and
// faces -Z; the workbench stands across the left half of that wall.
export const SHED = Object.freeze({
  x0: -2.2, x1: 3.9, z0: -2.2, z1: 1.8, wallHeight: 2.6, wall: 0.06,
  door: { x0: 0.8, x1: 3.4, height: 2.3 },
  bench: { x0: -1.6, x1: 1.75, z0: -2.16, z1: -0.98, top: 0.9, thickness: 0.055 },
});

function shedShapes() {
  const s = SHED, t = s.wall, h = s.wallHeight, d = s.door;
  const midZ = (s.z0 + s.z1) / 2, depth = s.z1 - s.z0;
  const b = s.bench;
  /** @type {Shape[]} */
  const shapes = [
    box(d.x0 - s.x0, h, t, [(s.x0 + d.x0) / 2, h / 2, s.z0 - t / 2]), // door wall, left of the door
    box(s.x1 - d.x1, h, t, [(d.x1 + s.x1) / 2, h / 2, s.z0 - t / 2]), // door wall, right of the door
    box(d.x1 - d.x0, h - d.height, t, [(d.x0 + d.x1) / 2, (h + d.height) / 2, s.z0 - t / 2]), // above the door
    box(s.x1 - s.x0 + 2 * t, h, t, [(s.x0 + s.x1) / 2, h / 2, s.z1 + t / 2]), // back wall
    box(t, h, depth, [s.x0 - t / 2, h / 2, midZ]), // left wall
    box(t, h, depth, [s.x1 + t / 2, h / 2, midZ]), // right wall
    box(b.x1 - b.x0, b.thickness, b.z1 - b.z0, [(b.x0 + b.x1) / 2, b.top - b.thickness / 2, (b.z0 + b.z1) / 2]), // bench top
    box(b.x1 - b.x0 - 0.1, 0.03, b.z1 - b.z0 - 0.1, [(b.x0 + b.x1) / 2, 0.235, (b.z0 + b.z1) / 2]), // bench shelf
  ];
  for (const x of [b.x0 + 0.08, b.x1 - 0.08]) {
    for (const z of [b.z0 + 0.06, b.z1 - 0.06]) shapes.push(box(0.07, b.top - b.thickness, 0.07, [x, (b.top - b.thickness) / 2, z]));
  }
  return shapes;
}

/** @type {Record<string, PropType>} */
export const PROP_TYPES = {
  shed: { label: 'Shed', surface: 'steel', shapes: shedShapes },

  slab: {
    label: 'Concrete slab',
    surface: 'concrete',
    shapes: ({ size = [4, 3], height = 0.03 }) => [box(size[0], height, size[1])],
  },

  fence: {
    label: 'Colorbond fence',
    surface: 'steel',
    shapes: ({ length = 2.4, height = 1.8 }) => [box(length, height, 0.05)],
  },

  houseWall: {
    label: 'House wall',
    surface: 'concrete',
    shapes: ({ length = 10, height = 2.7 }) => [box(length, height, 0.24)],
  },

  ramp: {
    label: 'Plywood kicker ramp',
    surface: 'timber',
    friction: 0.8,
    // rises towards +X
    shapes: ({ length = 0.9, width = 0.6, height = 0.18 }) => {
      const l = length / 2, w = width / 2;
      return [{ kind: 'hull', points: [-l, 0, -w, -l, 0, w, l, 0, -w, l, 0, w, l, height, -w, l, height, w] }];
    },
  },

  palletStack: {
    label: 'Pallets',
    surface: 'timber',
    shapes: ({ count = 2 }) => [box(1.2, 0.144 * count, 1.0)],
  },

  cableDrum: {
    label: 'Cable drum',
    surface: 'timber',
    shapes: () => [{ kind: 'cylinder', radius: 0.45, halfHeight: 0.26, pos: [0, 0.26, 0] }],
  },

  tyreStack: {
    label: 'Old tyres',
    surface: 'rubber',
    restitution: 0.4,
    shapes: ({ count = 3 }) => [{ kind: 'cylinder', radius: 0.33, halfHeight: 0.105 * count, pos: [0, 0.105 * count, 0] }],
  },

  gardenBed: {
    label: 'Garden bed',
    surface: 'timber',
    shapes: ({ size = [4, 1] }) => {
      const [w, d] = size, h = 0.22, t = 0.1;
      return [
        box(w, h, t, [0, h / 2, -d / 2 + t / 2]),
        box(w, h, t, [0, h / 2, d / 2 - t / 2]),
        box(t, h, d - 2 * t, [-w / 2 + t / 2, h / 2, 0]),
        box(t, h, d - 2 * t, [w / 2 - t / 2, h / 2, 0]),
        box(w - 2 * t, h - 0.04, d - 2 * t, [0, (h - 0.04) / 2, 0]),
      ];
    },
  },

  gumTree: {
    label: 'Gum tree',
    surface: 'timber',
    shapes: () => [{ kind: 'cylinder', radius: 0.24, halfHeight: 2.2, pos: [0, 2.2, 0] }],
  },

  hillsHoist: {
    label: 'Hills Hoist',
    surface: 'steel',
    shapes: () => [{ kind: 'cylinder', radius: 0.035, halfHeight: 1.1, pos: [0, 1.1, 0] }],
  },

  cone: {
    label: 'Witches hat',
    surface: 'plastic',
    dynamic: true,
    mass: 0.15,
    restitution: 0.2,
    shapes: () => [box(0.18, 0.016, 0.18), { kind: 'cone', radius: 0.068, halfHeight: 0.13, pos: [0, 0.146, 0] }],
  },

  brick: {
    label: 'Brick',
    surface: 'concrete',
    dynamic: true,
    mass: 2.5,
    friction: 0.8,
    shapes: () => [box(0.23, 0.076, 0.11)],
  },

  ball: {
    label: 'Ball',
    surface: 'rubber',
    dynamic: true,
    mass: 0.42,
    restitution: 0.6,
    friction: 0.6,
    shapes: () => [{ kind: 'ball', radius: 0.11, pos: [0, 0.11, 0] }],
  },
};
