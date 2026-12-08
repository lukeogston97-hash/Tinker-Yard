// Looks for the jumps, ramps, pipes, pallets, tyres and the boat.
import * as THREE from 'three';
import { boxUVsInMetres } from '../materials.js';
import { mesh, addBox, addRod, lathe, v3 } from './parts.js';

/** @typedef {import('./index.js').Builder} Builder */

/** Plywood UVs: grain repeats every 0.6 m. @param {THREE.BufferGeometry} g */
function plyUVs(g, tile = 0.6) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  return g;
}

/** A profile in the XY plane extruded across Z, centred on Z. @param {THREE.Shape} shape @param {number} width */
function extrudeAcross(shape, width) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 12 });
  g.translate(0, 0, -width / 2);
  return plyUVs(g);
}

/** @type {THREE.BufferGeometry | null} */
let palletCache = null;
/** One Australian-style pallet, 1.2 m x 1.0 m x 144 mm, as a single geometry. */
export function palletGeometry() {
  if (palletCache) return palletCache;
  const boxes = [];
  for (let i = 0; i < 7; i++) boxes.push({ s: [0.13, 0.022, 1.0], p: [-0.54 + i * 0.18, 0.133, 0] }); // top deck
  for (let i = 0; i < 3; i++) boxes.push({ s: [0.13, 0.018, 1.0], p: [-0.5 + i * 0.5, 0.009, 0] }); // bottom boards
  for (const z of [-0.44, 0, 0.44]) boxes.push({ s: [1.2, 0.1, 0.09], p: [0, 0.07, z] }); // bearers
  const parts = boxes.map(({ s, p }) => boxUVsInMetres(new THREE.BoxGeometry(s[0], s[1], s[2]), s[0], s[1], s[2], 0.6).translate(p[0], p[1], p[2]).toNonIndexed());
  const pos = [], norm = [], uv = [];
  for (const g of parts) {
    pos.push(...g.attributes.position.array);
    norm.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  palletCache = g;
  return g;
}

/** A car tyre lying flat, centred on its middle. @param {number} [r] outer radius @param {number} [w] width */
export function tyreGeometry(r = 0.32, w = 0.2) {
  const h = w / 2, inner = r * 0.62;
  return lathe([[inner, -h + 0.01], [inner + 0.03, -h], [r - 0.05, -h], [r - 0.012, -h + 0.025], [r, -h * 0.4], [r, h * 0.4], [r - 0.012, h - 0.025], [r - 0.05, h], [inner + 0.03, h], [inner, h - 0.01]], 40);
}

/** @type {Record<string, Builder>} */
export const PLAY = {
  ramp({ length = 0.9, width = 0.6, height = 0.18 }, { materials }) {
    const group = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(-length / 2, 0); s.lineTo(length / 2, 0); s.lineTo(length / 2, height); s.closePath();
    group.add(mesh(extrudeAcross(s, width), materials.get('plywood')));
    // timber back post and a steel lip at the leading edge
    addBox(group, materials.get('timber'), 0.04, height, width, [length / 2 - 0.02, height / 2, 0]);
    addBox(group, materials.get('galv'), 0.05, 0.004, width, [-length / 2 + 0.025, 0.002, 0]);
    return group;
  },

  tabletop({ length = 2.4, top = 0.8, width = 1.0, height = 0.22 }, { materials }) {
    const group = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(-length / 2, 0); s.lineTo(length / 2, 0); s.lineTo(top / 2, height); s.lineTo(-top / 2, height); s.closePath();
    group.add(mesh(extrudeAcross(s, width), materials.get('plywood')));
    // timber edging along both sides and painted lips
    const timber = materials.get('timber');
    for (const z of [-width / 2 - 0.02, width / 2 + 0.02]) {
      const edge = new THREE.Shape();
      edge.moveTo(-length / 2, 0); edge.lineTo(length / 2, 0); edge.lineTo(top / 2, height + 0.01); edge.lineTo(-top / 2, height + 0.01); edge.closePath();
      const e = mesh(new THREE.ExtrudeGeometry(edge, { depth: 0.04, bevelEnabled: false }), timber);
      e.position.z = z - 0.02;
      group.add(e);
    }
    for (const x of [-top / 2, top / 2]) addBox(group, materials.get('paintOrange'), 0.04, 0.006, width, [x, height + 0.003, 0]);
    return group;
  },

  quarterPipe({ radius = 0.6, width = 1.2, deck = 0.4 }, { materials }) {
    const group = new THREE.Group();
    const start = -(radius + deck) / 2;
    // side panels: the area under the curve plus the deck block
    const side = new THREE.Shape();
    side.moveTo(start, 0);
    const steps = 16;
    for (let i = 1; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2);
      side.lineTo(start + radius * Math.sin(a), radius * (1 - Math.cos(a)));
    }
    side.lineTo(start + radius + deck, radius);
    side.lineTo(start + radius + deck, 0);
    side.closePath();
    const timber = materials.get('timber');
    for (const z of [-width / 2, width / 2 - 0.02]) {
      const panel = mesh(plyUVs(new THREE.ExtrudeGeometry(side, { depth: 0.02, bevelEnabled: false, curveSegments: 16 })), materials.get('plywood'));
      panel.position.z = z;
      group.add(panel);
    }
    // the riding surface: a curved plywood sheet
    const g = new THREE.PlaneGeometry(1, width, steps, 1);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getX(i) + 0.5), a = t * (Math.PI / 2), z = p.getY(i);
      p.setXYZ(i, start + radius * Math.sin(a), radius * (1 - Math.cos(a)) + 0.004, z);
      uv.setXY(i, (t * radius * Math.PI) / 2 / 0.6, (z + width / 2) / 0.6);
    }
    g.computeVertexNormals();
    // the plane faced -Z before bending; flip so it faces the rider
    const idx = /** @type {THREE.BufferAttribute} */ (g.index);
    for (let i = 0; i < idx.count; i += 3) { const b = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, b); }
    g.computeVertexNormals();
    group.add(mesh(g, materials.get('plywood')));
    addBox(group, materials.get('plywood'), deck, 0.02, width, [start + radius + deck / 2, radius + 0.01, 0]);
    // steel coping along the lip
    addRod(group, materials.get('galv'), v3(start + radius + 0.02, radius + 0.03, -width / 2), v3(start + radius + 0.02, radius + 0.03, width / 2), 0.03, 12);
    addBox(group, timber, 0.06, radius, 0.06, [start + radius + deck - 0.03, radius / 2, -width / 2 + 0.05]);
    addBox(group, timber, 0.06, radius, 0.06, [start + radius + deck - 0.03, radius / 2, width / 2 - 0.05]);
    return group;
  },

  concretePipe({ length = 1.2, inner = 0.42, wall = 0.07 }, { materials }) {
    const outer = inner + wall, h = length / 2;
    // ring profile revolved round Y, then laid on its side along X; a socket at one end
    const g = lathe([[inner, h], [inner, -h], [outer, -h], [outer, h - 0.12], [outer + 0.04, h - 0.1], [outer + 0.04, h], [inner, h]], 40);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 1.5);
    g.rotateZ(Math.PI / 2);
    g.translate(0, outer, 0);
    return mesh(g, materials.get('pipe'));
  },

  palletStack({ count = 2 }, { materials }) {
    const group = new THREE.Group();
    for (let i = 0; i < count; i++) {
      const p = mesh(palletGeometry(), materials.get('timber'));
      p.position.y = i * 0.144;
      p.rotation.y = (i % 2) * 0.05;
      group.add(p);
    }
    return group;
  },

  cableDrum(_, { materials }) {
    const group = new THREE.Group();
    const flange = new THREE.CylinderGeometry(0.45, 0.45, 0.035, 36);
    for (const y of [0.0175, 0.5025]) {
      const f = mesh(flange, materials.get('plywood'));
      f.position.y = y;
      group.add(f);
    }
    const cable = mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.45, 36), materials.get('black'));
    cable.position.y = 0.26;
    group.add(cable);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 6), materials.get('galv'));
      bolt.position.set(Math.cos(a) * 0.22, 0.525, Math.sin(a) * 0.22);
      group.add(bolt);
    }
    return group;
  },

  tyreStack({ count = 3 }, { materials }) {
    const group = new THREE.Group();
    const tyre = tyreGeometry(0.33, 0.21);
    for (let i = 0; i < count; i++) {
      const t = mesh(tyre, materials.get('tyreWall'));
      t.position.set((i % 2) * 0.02, 0.105 + i * 0.21, (i % 3) * 0.01);
      t.rotation.y = i;
      group.add(t);
    }
    return group;
  },

  boatTrailer(_, { materials }) {
    const group = new THREE.Group();
    const galv = materials.get('galv'), alu = materials.get('alu');
    // trailer: rails, cross members, A-frame drawbar, coupling, jockey wheel
    for (const z of [-0.48, 0.48]) addBox(group, galv, 3.3, 0.08, 0.06, [-0.1, 0.42, z]);
    for (const x of [-1.6, -0.4, 0.8]) addBox(group, galv, 0.06, 0.06, 1.02, [x, 0.42, 0]);
    addRod(group, galv, v3(1.5, 0.42, -0.48), v3(2.25, 0.42, 0), 0.035, 8);
    addRod(group, galv, v3(1.5, 0.42, 0.48), v3(2.25, 0.42, 0), 0.035, 8);
    addBox(group, galv, 0.14, 0.08, 0.1, [2.3, 0.42, 0], { round: 0.02 });
    addRod(group, galv, v3(2.0, 0.05, 0.14), v3(2.0, 0.62, 0.14), 0.025, 8);
    const jockey = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16).rotateX(Math.PI / 2), materials.get('tyreWall'));
    jockey.position.set(2.0, 0.06, 0.14);
    group.add(jockey);
    addRod(group, galv, v3(1.85, 0.42, 0), v3(1.85, 0.8, 0), 0.03, 8); // winch post
    addBox(group, materials.get('darkPlastic'), 0.12, 0.1, 0.14, [1.85, 0.85, 0]);
    // bunks the hull rests on
    for (const z of [-0.32, 0.32]) addBox(group, materials.get('darkPlastic'), 2.6, 0.06, 0.1, [-0.3, 0.5, z]);
    // axle, wheels and mudguards
    addRod(group, galv, v3(-0.4, 0.24, -0.62), v3(-0.4, 0.24, 0.62), 0.03, 8);
    for (const z of [-0.68, 0.68]) {
      const wheel = mesh(tyreGeometry(0.24, 0.16).rotateX(Math.PI / 2), materials.get('tyreWall'));
      wheel.position.set(-0.4, 0.24, z);
      group.add(wheel);
      const rim = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 20).rotateX(Math.PI / 2), materials.get('wheelRim'));
      rim.position.set(-0.4, 0.24, z);
      group.add(rim);
      const guard = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 20, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), galv); // upper half
      guard.position.set(-0.4, 0.26, z);
      group.add(guard);
    }
    // the tinnie: a lofted aluminium hull, seats, a painted stripe and an outboard
    group.add(mesh(hullGeometry(), materials.get('aluHull')));
    for (const x of [-1.1, -0.1, 0.9]) addBox(group, alu, 0.28, 0.03, 1.25 - Math.max(0, x) * 0.35, [x, 0.92, 0]);
    for (const z of [-0.806, 0.806]) addBox(group, materials.get('boatPaint'), 2.3, 0.07, 0.012, [-0.6, 1.06, z]);
    const motor = new THREE.Group();
    motor.position.set(-1.88, 0, 0);
    addBox(motor, materials.get('bbqBody'), 0.32, 0.38, 0.28, [-0.1, 1.18, 0], { round: 0.05 });
    addBox(motor, materials.get('darkPlastic'), 0.1, 0.62, 0.1, [-0.08, 0.72, 0]);
    addBox(motor, materials.get('darkPlastic'), 0.22, 0.04, 0.12, [-0.08, 0.4, 0]);
    group.add(motor);
    return group;
  },
};

/** Tinnie hull: cross-sections from transom (x = -1.75) to bow (x = 1.95), outer skin only. */
function hullGeometry() {
  const sections = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = -1.75 + t * 3.7;
    const bow = Math.max(0, (t - 0.6) / 0.4); // 0 until 60% along, then closes to the bow
    const half = 0.8 * (1 - bow ** 1.6), chine = 0.6 * (1 - bow ** 1.3);
    const top = 1.12 + bow * 0.06, keel = 0.54 + bow ** 2 * 0.3, chineY = 0.67 + bow * 0.2;
    sections.push([[x, top, -half], [x, chineY, -chine], [x, keel, 0], [x, chineY, chine], [x, top, half]]);
  }
  const pos = [], idx = [];
  for (const s of sections) for (const p of s) pos.push(...p);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) {
      const a = i * 5 + k, b = a + 5;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  // transom plate
  idx.push(0, 4, 1, 1, 4, 3, 1, 3, 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
