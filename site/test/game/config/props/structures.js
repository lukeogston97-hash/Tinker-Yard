// Buildings, slabs and fences.
import { box } from './shapes.js';

/** @typedef {import('./shapes.js').PropType} PropType @typedef {import('./shapes.js').Shape} Shape */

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
export const STRUCTURES = {
  shed: { label: 'Shed', surface: 'steel', shapes: shedShapes },

  slab: {
    label: 'Concrete slab',
    surface: 'concrete',
    footprint: ({ size = [4, 3] }) => size,
    shapes: ({ size = [4, 3], height = 0.03 }) => [box(size[0], height, size[1])],
  },

  pavers: {
    label: 'Paver path',
    surface: 'concrete',
    footprint: ({ size = [4, 1.2] }) => size,
    shapes: ({ size = [4, 1.2], height = 0.03 }) => [box(size[0], height, size[1])],
  },

  fence: {
    label: 'Colorbond fence',
    surface: 'steel',
    shapes: ({ length = 2.4, height = 1.8 }) => [box(length, height, 0.05)],
  },

  // House wall facing the yard (-Z), with an air conditioner unit at acAt (local x)
  houseWall: {
    label: 'House',
    surface: 'concrete',
    shapes: ({ length = 10, height = 2.7, acAt = null }) => {
      /** @type {Shape[]} */
      const shapes = [box(length, height, 0.24)];
      if (acAt !== null) shapes.push(box(0.84, 0.62, 0.32, [acAt, 0.31, -0.28]));
      return shapes;
    },
  },
};
