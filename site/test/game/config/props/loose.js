// Loose things the physics moves: knock them over, push them around, stack
// them, build with them. Masses are real, so a 1.9 kg buggy bounces off a
// wheelie bin but sends a cone flying.
import { box, cylinder, ball, capsule, hull, ring } from './shapes.js';

/** @typedef {import('./shapes.js').PropType} PropType @typedef {import('./shapes.js').Shape} Shape */

/** @type {Record<string, PropType>} */
export const LOOSE = {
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

  plank: {
    label: 'Plank',
    surface: 'timber',
    dynamic: true,
    mass: 2.2,
    friction: 0.8,
    shapes: () => [box(1.4, 0.035, 0.19)],
  },

  soccerBall: {
    label: 'Soccer ball',
    surface: 'rubber',
    dynamic: true,
    mass: 0.43,
    restitution: 0.65,
    friction: 0.6,
    damping: [0.25, 0.4],
    shapes: () => [ball(0.11)],
  },

  // Aussie rules footy: lies along X and bounces any which way.
  footy: {
    label: 'Footy',
    surface: 'rubber',
    dynamic: true,
    mass: 0.45,
    restitution: 0.6,
    friction: 0.7,
    damping: [0.25, 0.5],
    shapes: () => [capsule(0.085, 0.12, [0, 0.085, 0], [0, 0, Math.PI / 2])],
  },

  tennisBall: {
    label: 'Tennis ball',
    surface: 'rubber',
    dynamic: true,
    mass: 0.058,
    restitution: 0.75,
    friction: 0.6,
    damping: [0.3, 0.5],
    shapes: () => [ball(0.033)],
  },

  tyre: {
    label: 'Tyre',
    surface: 'rubber',
    dynamic: true,
    mass: 8.5,
    restitution: 0.45,
    friction: 0.95,
    shapes: () => [cylinder(0.32, 0.2)],
  },

  bucket: {
    label: 'Bucket',
    surface: 'plastic',
    dynamic: true,
    mass: 0.5,
    restitution: 0.25,
    shapes: () => [hull([...ring(0.115, 0, 10), ...ring(0.145, 0.28, 10)])],
  },

  cardboardBox: {
    label: 'Cardboard box',
    surface: 'plastic',
    dynamic: true,
    mass: 0.6,
    friction: 0.6,
    restitution: 0.1,
    shapes: ({ size = [0.42, 0.3, 0.32] }) => [box(size[0], size[1], size[2])],
  },

  // White monobloc chair, facing +Z.
  plasticChair: {
    label: 'Plastic chair',
    surface: 'plastic',
    dynamic: true,
    mass: 2.4,
    friction: 0.5,
    shapes: () => [
      box(0.46, 0.04, 0.44, [0, 0.44, 0.02]),
      box(0.46, 0.44, 0.04, [0, 0.68, -0.21], [-0.14, 0, 0]),
      box(0.04, 0.44, 0.04, [-0.2, 0.22, 0.19]),
      box(0.04, 0.44, 0.04, [0.2, 0.22, 0.19]),
      box(0.04, 0.44, 0.04, [-0.2, 0.22, -0.17]),
      box(0.04, 0.44, 0.04, [0.2, 0.22, -0.17]),
    ],
  },

  esky: {
    label: 'Esky',
    surface: 'plastic',
    dynamic: true,
    mass: 3,
    friction: 0.6,
    shapes: () => [box(0.56, 0.4, 0.38)],
  },

  jerryCan: {
    label: 'Jerry can',
    surface: 'plastic',
    dynamic: true,
    mass: 1.2,
    friction: 0.6,
    shapes: () => [box(0.36, 0.46, 0.17)],
  },

  // lid: 'red' (rubbish), 'yellow' (recycling) or 'green' (garden)
  wheelieBin: {
    label: 'Wheelie bin',
    surface: 'plastic',
    dynamic: true,
    mass: 11,
    friction: 0.6,
    shapes: () => [box(0.58, 1.0, 0.72), box(0.6, 0.05, 0.76, [0, 1.025, 0])],
  },
};
