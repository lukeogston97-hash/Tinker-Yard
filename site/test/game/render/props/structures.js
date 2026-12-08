// Looks for the house, slabs, paths, fences and the shed.
import * as THREE from 'three';
import { boxUVsInMetres } from '../materials.js';
import { buildShed } from '../shed.js';
import { mesh, addBox, addRod, corrugated, v3 } from './parts.js';

/** @typedef {import('./index.js').Builder} Builder */

/** A flat slab with texture tiled in metres. @param {number} w @param {number} d @param {number} height @param {THREE.Material} m @param {number} tile */
function slabMesh(w, d, height, m, tile) {
  const g = boxUVsInMetres(new THREE.BoxGeometry(w, height, d), w, height, d, tile);
  g.translate(0, height / 2, 0);
  return mesh(g, m, false);
}

/** @type {Record<string, Builder>} */
export const STRUCTURES = {
  slab: ({ size = [4, 3], height = 0.03 }, { materials }) => slabMesh(size[0], size[1], height, materials.get('concrete'), 2),

  pavers: ({ size = [4, 1.2], height = 0.03 }, { materials }) => slabMesh(size[0], size[1], height, materials.get('pavers'), 1.2),

  fence({ length = 2.4, height = 1.8 }, { materials }) {
    const group = new THREE.Group();
    const sheet = mesh(corrugated(length, height), materials.get('colorbond'));
    sheet.position.y = height / 2;
    group.add(sheet);
    const steel = materials.get('steel');
    addBox(group, steel, length, 0.05, 0.07, [0, height + 0.02, 0.01]); // capping rail
    addBox(group, steel, length, 0.04, 0.05, [0, 0.03, 0.01]); // bottom rail
    const posts = Math.max(1, Math.round(length / 2.4));
    for (let i = 0; i <= posts; i++) addBox(group, steel, 0.05, height + 0.06, 0.05, [-length / 2 + (i * length) / posts, (height + 0.06) / 2, 0.035]);
    return group;
  },

  houseWall({ length = 10, height = 2.7, acAt = null }, { materials }) {
    const group = new THREE.Group();
    const fascia = materials.get('fascia');
    // brick face towards the yard (-Z), mapped in metres: one tile = 0.47 x 0.34 m
    const face = new THREE.PlaneGeometry(length, height);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * length) / 0.47, (uv.getY(i) * height) / 0.34);
    face.rotateY(Math.PI);
    const brick = mesh(face, materials.get('brick'));
    brick.position.set(0, height / 2, -0.121);
    group.add(brick);
    addBox(group, fascia, length, height, 0.24, [0, height / 2, 0]);

    // sliding door and windows: dark glass in white frames, with sills
    /** @param {number} x @param {number} y @param {number} w @param {number} h @param {boolean} sill */
    const opening = (x, y, w, h, sill) => {
      addBox(group, fascia, w + 0.1, h + 0.1, 0.06, [x, y + h / 2, -0.14]);
      const glass = mesh(new THREE.BoxGeometry(w, h, 0.02), materials.get('glass'), false);
      glass.position.set(x, y + h / 2, -0.175);
      group.add(glass);
      addBox(group, fascia, 0.05, h, 0.03, [x, y + h / 2, -0.19]); // mullion
      if (sill) addBox(group, materials.get('concrete'), w + 0.2, 0.05, 0.12, [x, y - 0.03, -0.2]);
    };
    opening(-2.2, 0.02, 2.4, 2.1, false);
    opening(4.6, 1.0, 1.8, 1.1, true);
    opening(-8.0, 1.0, 1.4, 1.1, true);

    // eave, gutter, roof, downpipes
    addBox(group, fascia, length + 0.4, 0.06, 0.7, [0, height + 0.03, -0.3]);
    addBox(group, fascia, length + 0.4, 0.13, 0.12, [0, height + 0.02, -0.66]);
    const roof = mesh(new THREE.BoxGeometry(length + 0.4, 0.04, 4), materials.get('roof'));
    roof.position.set(0, height + 0.75, 1.3);
    roof.rotation.x = -0.4;
    group.add(roof);
    for (const x of [-length / 2 + 0.25, length / 2 - 0.25]) {
      addRod(group, fascia, v3(x, height - 0.02, -0.66), v3(x, height - 0.25, -0.2), 0.035, 10);
      addRod(group, fascia, v3(x, height - 0.25, -0.2), v3(x, 0.12, -0.2), 0.04, 12);
    }

    // garden tap and a hose reel by the door
    const galv = materials.get('galv');
    addRod(group, galv, v3(-0.6, 0.55, -0.13), v3(-0.6, 0.55, -0.22), 0.012, 8);
    addBox(group, materials.get('darkPlastic'), 0.06, 0.05, 0.05, [-0.6, 0.6, -0.22]);
    const reel = mesh(new THREE.TorusGeometry(0.16, 0.05, 10, 28), materials.get('binGreen'));
    reel.position.set(-1.1, 0.45, -0.2);
    group.add(reel);

    // split-system air conditioner on its stand
    if (acAt !== null) {
      const unit = new THREE.Group();
      unit.position.set(acAt, 0, -0.28);
      addBox(unit, materials.get('acUnit'), 0.8, 0.56, 0.28, [0, 0.36, 0], { round: 0.02 });
      const grille = mesh(new THREE.CircleGeometry(0.2, 28), materials.get('darkPlastic'), false);
      grille.position.set(-0.12, 0.36, -0.142);
      grille.rotation.y = Math.PI;
      unit.add(grille);
      addBox(unit, materials.get('darkPlastic'), 0.84, 0.08, 0.32, [0, 0.04, 0]);
      group.add(unit);
    }
    return group;
  },

  shed: (_, ctx) => buildShed(ctx),
};
