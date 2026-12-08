// The garden and backyard furniture: beds, trees, the Hills Hoist, the tank,
// the trampoline, the sandpit and the patio things.
import { box, cylinder, withSurface } from './shapes.js';

/** @typedef {import('./shapes.js').PropType} PropType @typedef {import('./shapes.js').Shape} Shape */

/** Four walls and a fill, for raised beds and frames. @param {number} w @param {number} d @param {number} h @param {number} t @param {number} fill */
function frame(w, d, h, t, fill) {
  return [
    box(w, h, t, [0, h / 2, -d / 2 + t / 2]),
    box(w, h, t, [0, h / 2, d / 2 - t / 2]),
    box(t, h, d - 2 * t, [-w / 2 + t / 2, h / 2, 0]),
    box(t, h, d - 2 * t, [w / 2 - t / 2, h / 2, 0]),
    box(w - 2 * t, fill, d - 2 * t, [0, fill / 2, 0]),
  ];
}

/** @type {Record<string, PropType>} */
export const GARDEN = {
  // Timber sleeper bed. hedge: true plants a dense row of big shrubs.
  gardenBed: {
    label: 'Garden bed',
    surface: 'timber',
    shapes: ({ size = [4, 1] }) => frame(size[0], size[1], 0.22, 0.1, 0.18),
  },

  // Corrugated iron raised bed with vegetables.
  veggieBed: {
    label: 'Veggie patch',
    surface: 'steel',
    shapes: ({ size = [3, 1] }) => frame(size[0], size[1], 0.45, 0.03, 0.38),
  },

  gumTree: {
    label: 'Gum tree',
    surface: 'timber',
    shapes: () => [cylinder(0.24, 4.4)],
  },

  lemonTree: {
    label: 'Lemon tree',
    surface: 'timber',
    shapes: () => [cylinder(0.06, 1.0)],
  },

  hillsHoist: {
    label: 'Hills Hoist',
    surface: 'steel',
    shapes: () => [cylinder(0.035, 2.2)],
  },

  waterTank: {
    label: 'Rainwater tank',
    surface: 'steel',
    shapes: () => [cylinder(0.84, 1.95)],
  },

  // Round trampoline, mat 0.85 m up: buggies fit underneath.
  trampoline: {
    label: 'Trampoline',
    surface: 'rubber',
    restitution: 0.6,
    shapes: () => {
      /** @type {Shape[]} */
      const shapes = [cylinder(1.56, 0.06, [0, 0.85, 0])];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        shapes.push(cylinder(0.025, 0.85, [Math.cos(a) * 1.45, 0.425, Math.sin(a) * 1.45]));
      }
      return shapes;
    },
  },

  // Low timber frame full of sand (loose and slippery).
  sandpit: {
    label: 'Sandpit',
    surface: 'timber',
    footprint: ({ size = [2.2, 2.2] }) => size,
    shapes: ({ size = [2.2, 2.2] }) => {
      const [w, d] = size;
      const shapes = frame(w, d, 0.06, 0.09, 0.035);
      shapes[4] = withSurface(shapes[4], 'sand');
      return shapes;
    },
  },

  dogKennel: {
    label: 'Dog kennel',
    surface: 'timber',
    shapes: () => [box(0.95, 1.0, 0.8)],
  },

  woodpile: {
    label: 'Firewood',
    surface: 'timber',
    shapes: () => [box(1.6, 0.85, 0.62)],
  },

  brickPallet: {
    label: 'Pallet of bricks',
    surface: 'concrete',
    shapes: () => [box(1.16, 0.78, 1.0)],
  },

  bbq: {
    label: 'Barbecue',
    surface: 'steel',
    shapes: () => [box(1.3, 1.02, 0.6)],
  },

  // Timber picnic setting: table and two benches, room to drive underneath.
  outdoorTable: {
    label: 'Outdoor table',
    surface: 'timber',
    shapes: () => {
      /** @type {Shape[]} */
      const shapes = [box(1.8, 0.04, 0.8, [0, 0.72, 0])];
      for (const z of [-0.62, 0.62]) shapes.push(box(1.8, 0.04, 0.28, [0, 0.42, z]));
      for (const x of [-0.72, 0.72]) {
        for (const z of [-0.26, 0.26]) shapes.push(box(0.07, 0.7, 0.07, [x, 0.35, z]));
        for (const z of [-0.62, 0.62]) shapes.push(box(0.07, 0.4, 0.07, [x, 0.2, z]));
      }
      return shapes;
    },
  },
};
