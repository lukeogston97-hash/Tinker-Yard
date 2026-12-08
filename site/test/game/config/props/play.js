// Things to drive at, over, under and through.
import { box, cylinder, hull } from './shapes.js';

/** @typedef {import('./shapes.js').PropType} PropType @typedef {import('./shapes.js').Shape} Shape */

/** @type {Record<string, PropType>} */
export const PLAY = {
  // Plywood kicker, rises towards +X.
  ramp: {
    label: 'Kicker ramp',
    surface: 'timber',
    friction: 0.8,
    shapes: ({ length = 0.9, width = 0.6, height = 0.18 }) => {
      const l = length / 2, w = width / 2;
      return [hull([[-l, 0, -w], [-l, 0, w], [l, 0, -w], [l, 0, w], [l, height, -w], [l, height, w]])];
    },
  },

  // Up ramp, flat top, down ramp, along X.
  tabletop: {
    label: 'Tabletop jump',
    surface: 'timber',
    friction: 0.8,
    shapes: ({ length = 2.4, top = 0.8, width = 1.0, height = 0.22 }) => {
      const l = length / 2, t = top / 2, w = width / 2;
      return [hull([[-l, 0, -w], [-l, 0, w], [l, 0, -w], [l, 0, w], [-t, height, -w], [-t, height, w], [t, height, -w], [t, height, w]])];
    },
  },

  // Curved plywood ramp that turns vertical at the top, rising towards +X, with a deck behind.
  quarterPipe: {
    label: 'Quarter pipe',
    surface: 'timber',
    friction: 0.8,
    shapes: ({ radius = 0.6, width = 1.2, deck = 0.4 }) => {
      const w = width / 2, slices = 8, start = -(radius + deck) / 2;
      /** @type {Shape[]} */
      const shapes = [];
      for (let i = 0; i < slices; i++) {
        const a0 = (i / slices) * (Math.PI / 2), a1 = ((i + 1) / slices) * (Math.PI / 2);
        const x0 = start + radius * Math.sin(a0), x1 = start + radius * Math.sin(a1);
        const y0 = radius * (1 - Math.cos(a0)), y1 = radius * (1 - Math.cos(a1));
        shapes.push(hull([[x0, 0, -w], [x0, 0, w], [x1, 0, -w], [x1, 0, w], [x0, y0, -w], [x0, y0, w], [x1, y1, -w], [x1, y1, w]]));
      }
      shapes.push(box(deck, radius, width, [start + radius + deck / 2, radius / 2, 0]));
      return shapes;
    },
  },

  // Concrete stormwater pipe on its side, axis along X: drive through it.
  concretePipe: {
    label: 'Concrete pipe',
    surface: 'concrete',
    shapes: ({ length = 1.2, inner = 0.42, wall = 0.07 }) => {
      const segments = 12, outer = inner + wall, mid = inner + wall / 2;
      const chord = 2 * outer * Math.sin(Math.PI / segments) + 0.01;
      /** @type {Shape[]} */
      const shapes = [];
      for (let k = 0; k < segments; k++) {
        const a = (k / segments) * Math.PI * 2;
        shapes.push(box(length, wall, chord, [0, outer + Math.cos(a) * mid, Math.sin(a) * mid], [a, 0, 0]));
      }
      return shapes;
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
    shapes: () => [cylinder(0.45, 0.52)],
  },

  tyreStack: {
    label: 'Old tyres',
    surface: 'rubber',
    restitution: 0.4,
    shapes: ({ count = 3 }) => [cylinder(0.33, 0.21 * count)],
  },

  // Tinnie on a galvanised trailer, towbar towards +X.
  boatTrailer: {
    label: 'Boat on a trailer',
    surface: 'steel',
    shapes: () => {
      /** @type {Shape[]} */
      const shapes = [
        box(3.3, 0.08, 0.06, [-0.1, 0.42, -0.48]),
        box(3.3, 0.08, 0.06, [-0.1, 0.42, 0.48]),
        box(1.2, 0.08, 0.08, [1.75, 0.42, 0]),
        box(0.06, 0.36, 0.06, [2.0, 0.24, 0.14]),
        hull([
          [-1.75, 1.12, -0.8], [-1.75, 1.12, 0.8], [-1.75, 0.68, -0.58], [-1.75, 0.68, 0.58], [-1.75, 0.55, 0],
          [0, 1.12, -0.8], [0, 1.12, 0.8], [0, 0.66, -0.62], [0, 0.66, 0.62], [0, 0.53, 0],
          [1.6, 1.15, -0.45], [1.6, 1.15, 0.45], [1.95, 1.18, 0], [1.75, 0.85, 0],
        ]),
      ];
      for (const z of [-0.68, 0.68]) {
        shapes.push(cylinder(0.24, 0.16, [-0.4, 0.24, z], [Math.PI / 2, 0, 0]));
        shapes.push(box(0.62, 0.03, 0.24, [-0.4, 0.53, z]));
      }
      return shapes;
    },
  },
};
