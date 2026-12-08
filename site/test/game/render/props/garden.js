// Looks for the garden and the backyard furniture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxUVsInMetres } from '../materials.js';
import { rng } from '../../core/math.js';
import { mesh, addBox, addRod, lathe, corrugated, corrugatedCylinder, taperedTube, v3 } from './parts.js';
import { foliageBlob, leafSpray } from './foliage.js';
import { palletGeometry } from './play.js';

/** @typedef {import('./index.js').Builder} Builder @typedef {import('./index.js').BuildContext} BuildContext */

/** Timber sleeper frame around a bed of soil or mulch. @param {THREE.Group} group @param {BuildContext} ctx @param {number} w @param {number} d */
function sleeperFrame(group, { materials }, w, d) {
  const h = 0.22, t = 0.1, timber = materials.get('timber');
  /** @param {number} sw @param {number} sd @param {number} x @param {number} z */
  const sleeper = (sw, sd, x, z) => {
    const s = mesh(boxUVsInMetres(new THREE.BoxGeometry(sw, h, sd), sw, h, sd, 1), timber);
    s.position.set(x, h / 2, z);
    group.add(s);
  };
  sleeper(w, t, 0, -d / 2 + t / 2);
  sleeper(w, t, 0, d / 2 - t / 2);
  sleeper(t, d - 2 * t, -w / 2 + t / 2, 0);
  sleeper(t, d - 2 * t, w / 2 - t / 2, 0);
  const soil = mesh(new THREE.BoxGeometry(w - 2 * t, 0.02, d - 2 * t), materials.get('mulch'), false);
  soil.position.y = h - 0.03;
  group.add(soil);
  return h;
}

/**
 * A shrub: a cluster of lumpy blobs, so the outline reads as foliage, not a ball.
 * @param {THREE.Group} group @param {THREE.Material} m @param {number} x @param {number} y @param {number} z
 * @param {number} size @param {number} seed @param {import('./foliage.js').Palette} palette
 */
function shrub(group, m, x, y, z, size, seed, palette) {
  const r = rng(seed * 31 + 7);
  const parts = 3 + Math.floor(r() * 2);
  for (let i = 0; i < parts; i++) {
    const k = i === 0 ? 0.85 : 0.45 + r() * 0.3;
    const a = r() * Math.PI * 2, off = i === 0 ? 0 : size * 0.55;
    const s = mesh(foliageBlob(seed + i, palette), m);
    s.scale.set(size * k * 1.1, size * k * (0.9 + r() * 0.25), size * k);
    s.position.set(x + Math.cos(a) * off, y + size * (0.7 + (i === 0 ? 0 : r() * 0.35)), z + Math.sin(a) * off * 0.6);
    s.rotation.y = r() * Math.PI;
    group.add(s);
  }
}

/** @type {Record<string, Builder>} */
export const GARDEN = {
  gardenBed({ size = [4, 1], hedge = false }, ctx) {
    const [w, d] = size;
    const group = new THREE.Group();
    const top = sleeperFrame(group, ctx, w, d);
    const r = rng(Math.round(w * 100 + d * 10));
    const foliage = ctx.materials.get('foliage');
    if (hedge) {
      // a dense row of big shrubs, tall enough to hide most of the fence
      const count = Math.ceil(w / (ctx.detail === 'low' ? 1.0 : 0.55));
      for (let i = 0; i < count; i++) {
        const along = -w / 2 + 0.3 + ((i + 0.5 + (r() - 0.5) * 0.4) / count) * (w - 0.6);
        shrub(group, foliage, along, top - 0.05, (r() - 0.5) * 0.25, 0.5 + r() * 0.32, i * 7 + 3, 'hedge');
      }
    } else {
      const count = Math.ceil(w / (ctx.detail === 'low' ? 1.1 : 0.7));
      const flowers = [ctx.materials.get('tomato'), ctx.materials.get('lemon'), ctx.materials.get('chair')];
      const bloom = new THREE.SphereGeometry(0.035, 8, 6);
      for (let i = 0; i < count; i++) {
        const along = -w / 2 + 0.35 + r() * (w - 0.7), across = (r() - 0.5) * (d - 0.5);
        const size = 0.2 + r() * 0.2;
        shrub(group, foliage, along, top - 0.04, across, size, i * 5 + 1, 'bush');
        if (r() < 0.6) {
          const m = flowers[Math.floor(r() * flowers.length)];
          for (let k = 0; k < 5; k++) {
            const a = r() * Math.PI * 2, e = 0.3 + r() * 0.9;
            const f = mesh(bloom, m, false);
            f.position.set(along + Math.cos(a) * Math.cos(e) * size * 1.1, top + size * 0.75 + Math.sin(e) * size * 0.9, across + Math.sin(a) * Math.cos(e) * size);
            group.add(f);
          }
        }
      }
    }
    return group;
  },

  veggieBed({ size = [3, 1] }, { materials, detail }) {
    const [w, d] = size, h = 0.45;
    const group = new THREE.Group();
    const steel = materials.get('veggieSteel');
    for (const [len, x, z, rot] of /** @type {[number, number, number, number][]} */ ([[w, 0, -d / 2, 0], [w, 0, d / 2, Math.PI], [d, -w / 2, 0, -Math.PI / 2], [d, w / 2, 0, Math.PI / 2]])) {
      const wall = mesh(corrugated(len, h, 0.076, 0.01), steel);
      wall.position.set(x, h / 2, z);
      wall.rotation.y = rot;
      group.add(wall);
    }
    const capping = materials.get('galv');
    addBox(group, capping, w + 0.03, 0.02, 0.03, [0, h, -d / 2]);
    addBox(group, capping, w + 0.03, 0.02, 0.03, [0, h, d / 2]);
    const soil = mesh(new THREE.BoxGeometry(w - 0.02, 0.02, d - 0.02), materials.get('soil'), false);
    soil.position.y = h - 0.07;
    group.add(soil);
    // lettuces along one side, staked tomatoes along the other
    const r = rng(77), foliage = materials.get('foliage');
    const rows = Math.floor(w / 0.38);
    for (let i = 0; i < rows; i++) {
      const x = -w / 2 + 0.25 + i * ((w - 0.5) / Math.max(1, rows - 1));
      const lettuce = mesh(foliageBlob(i + 20, 'bush', detail === 'low' ? 2 : 3), foliage);
      lettuce.scale.set(0.13, 0.08, 0.13);
      lettuce.position.set(x, h - 0.02, d * 0.22);
      group.add(lettuce);
      if (i % 2 === 0) {
        addRod(group, materials.get('timber'), v3(x, h - 0.06, -d * 0.2), v3(x, h + 0.75, -d * 0.2), 0.012, 6);
        const bush = mesh(foliageBlob(i + 30, 'citrus', detail === 'low' ? 2 : 3), foliage);
        bush.scale.set(0.2, 0.32, 0.2);
        bush.position.set(x, h + 0.35, -d * 0.2);
        group.add(bush);
        const tomato = new THREE.SphereGeometry(0.03, 10, 8);
        for (let k = 0; k < 4; k++) {
          const t = mesh(tomato, materials.get('tomato'), false);
          const a = r() * Math.PI * 2;
          t.position.set(x + Math.cos(a) * 0.17, h + 0.2 + r() * 0.35, -d * 0.2 + Math.sin(a) * 0.17);
          group.add(t);
        }
      }
    }
    return group;
  },

  gumTree(_, { materials, detail }) {
    const group = new THREE.Group();
    const r = rng(13);
    const bark = materials.get('bark');
    // trunk with a gentle lean, then main limbs that fork towards the light
    const trunkPts = [v3(0, 0, 0), v3(0.05, 1.5, 0.02), v3(0.12, 3.0, -0.05), v3(0.1, 4.4, 0.04)];
    group.add(mesh(taperedTube(trunkPts, [0.3, 0.24, 0.2, 0.16], 14), bark));
    /** @type {THREE.BufferGeometry[]} */
    const cards = [];
    const limbs = detail === 'low' ? 4 : 6;
    for (let i = 0; i < limbs; i++) {
      const a = (i / limbs) * Math.PI * 2 + r() * 0.6;
      const lean = 0.5 + r() * 0.5, len = 2.6 + r() * 1.4;
      const start = v3(0.1, 3.4 + r() * 0.9, 0.0);
      const mid = start.clone().add(v3(Math.cos(a) * len * 0.45 * lean, len * 0.55, Math.sin(a) * len * 0.45 * lean));
      const end = start.clone().add(v3(Math.cos(a) * len * lean, len * 0.85, Math.sin(a) * len * lean));
      group.add(mesh(taperedTube([start, mid, end], [0.12, 0.07, 0.03], 8), bark));
      // hanging sprays of leaves around the outer half of each limb
      const sprays = detail === 'low' ? 4 : 9;
      for (let k = 0; k < sprays; k++) {
        const t = 0.45 + (k / sprays) * 0.6;
        const p = new THREE.Vector3().lerpVectors(mid, end, Math.min(1, t)).add(v3((r() - 0.5) * 1.6, (r() - 0.6) * 1.0, (r() - 0.5) * 1.6));
        cards.push(...leafSpray(p, 1.2 + r() * 0.7, r));
      }
    }
    const leaves = mesh(/** @type {THREE.BufferGeometry} */ (mergeGeometries(cards)), materials.get('gumLeaves'));
    group.add(leaves);
    return group;
  },

  lemonTree(_, { materials, detail }) {
    const group = new THREE.Group();
    group.add(mesh(taperedTube([v3(0, 0, 0), v3(0.02, 0.6, 0), v3(-0.02, 1.05, 0.02)], [0.07, 0.055, 0.04], 8), materials.get('bark')));
    const foliage = materials.get('foliage');
    const r = rng(42);
    for (let i = 0; i < 3; i++) {
      const c = mesh(foliageBlob(i + 40, 'citrus', detail === 'low' ? 2 : 3), foliage);
      c.scale.set(0.75, 0.62, 0.72);
      c.position.set((r() - 0.5) * 0.5, 1.55 + (r() - 0.5) * 0.3, (r() - 0.5) * 0.5);
      group.add(c);
    }
    const lemon = new THREE.SphereGeometry(0.042, 10, 8);
    lemon.scale(1, 1.25, 1);
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2, e = -0.3 + r() * 1.1;
      const l = mesh(lemon, materials.get('lemon'));
      l.position.set(Math.cos(a) * Math.cos(e) * 0.82, 1.55 + Math.sin(e) * 0.62, Math.sin(a) * Math.cos(e) * 0.8);
      group.add(l);
    }
    return group;
  },

  hillsHoist(_, { materials }) {
    const group = new THREE.Group();
    const galv = materials.get('galv');
    addRod(group, galv, v3(0, 0, 0), v3(0, 2.18, 0), 0.035, 14);
    addRod(group, galv, v3(0, 2.1, 0), v3(0, 2.24, 0), 0.06, 14); // head
    addRod(group, galv, v3(0, 0.95, 0), v3(0.22, 0.95, 0), 0.012, 6); // winding handle
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      addRod(group, galv, v3(0, 2.18, 0), v3(Math.cos(a) * 1.45, 2.34, Math.sin(a) * 1.45), 0.014, 6);
      addRod(group, galv, v3(0, 1.75, 0), v3(Math.cos(a) * 0.9, 2.25, Math.sin(a) * 0.9), 0.011, 6); // stays
    }
    const lines = [];
    for (let ring = 1; ring <= 4; ring++) {
      const rad = ring * 0.34;
      for (let i = 0; i < 4; i++) {
        const a0 = (i * Math.PI) / 2 + Math.PI / 4, a1 = a0 + Math.PI / 2;
        const y = 2.18 + ring * 0.04;
        lines.push(Math.cos(a0) * rad, y, Math.sin(a0) * rad, Math.cos(a1) * rad, y, Math.sin(a1) * rad);
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9a9d9f })));
    return group;
  },

  waterTank(_, { materials }) {
    const group = new THREE.Group();
    const zinc = materials.get('zinc');
    const base = mesh(new THREE.CylinderGeometry(0.92, 0.94, 0.1, 40), materials.get('concrete'));
    base.position.y = 0.05;
    group.add(base);
    const wall = mesh(corrugatedCylinder(0.82, 1.75, 72, 0.012), zinc);
    wall.position.y = 0.1 + 0.875;
    group.add(wall);
    const roof = mesh(lathe([[0.84, 0], [0.84, 0.03], [0.5, 0.12], [0.12, 0.16], [0.0, 0.17]], 40), zinc);
    roof.position.y = 1.85;
    group.add(roof);
    const strainer = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 20), materials.get('darkPlastic'));
    strainer.position.set(0.3, 1.97, 0.1);
    group.add(strainer);
    for (const y of [0.55, 1.4]) {
      const band = mesh(new THREE.TorusGeometry(0.835, 0.012, 6, 64), zinc);
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      group.add(band);
    }
    // tap at the bottom, facing the yard
    const galv = materials.get('galv');
    addRod(group, galv, v3(0, 0.22, -0.82), v3(0, 0.22, -0.95), 0.02, 8);
    addRod(group, galv, v3(0, 0.22, -0.95), v3(0, 0.15, -0.95), 0.015, 8);
    addBox(group, materials.get('binRed'), 0.06, 0.02, 0.02, [0, 0.26, -0.95]);
    return group;
  },

  trampoline(_, { materials, detail }) {
    const group = new THREE.Group();
    const galv = materials.get('galv'), top = 0.85;
    const frame = mesh(new THREE.TorusGeometry(1.5, 0.022, 8, 72), galv);
    frame.rotation.x = Math.PI / 2;
    frame.position.y = top - 0.02;
    group.add(frame);
    const mat = mesh(new THREE.CircleGeometry(1.36, 56), materials.get('trampMat'));
    mat.rotation.x = -Math.PI / 2;
    mat.position.y = top - 0.03;
    group.add(mat);
    const pad = mesh(new THREE.TorusGeometry(1.46, 0.11, 10, 72), materials.get('padding'));
    pad.rotation.x = Math.PI / 2;
    pad.scale.z = 0.35;
    pad.position.y = top;
    group.add(pad);
    // W legs: pairs of uprights joined by a bar on the ground
    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * Math.PI * 2 + 0.25, a1 = a0 + 0.5;
      const p0 = v3(Math.cos(a0) * 1.45, 0, Math.sin(a0) * 1.45), p1 = v3(Math.cos(a1) * 1.45, 0, Math.sin(a1) * 1.45);
      addRod(group, galv, p0, v3(p0.x, top - 0.02, p0.z), 0.022, 8);
      addRod(group, galv, p1, v3(p1.x, top - 0.02, p1.z), 0.022, 8);
      addRod(group, galv, v3(p0.x, 0.03, p0.z), v3(p1.x, 0.03, p1.z), 0.022, 8);
    }
    // safety net on padded poles
    const poles = 8, netTop = 2.55;
    for (let i = 0; i < poles; i++) {
      const a = (i / poles) * Math.PI * 2;
      const foot = v3(Math.cos(a) * 1.5, top, Math.sin(a) * 1.5), head = v3(Math.cos(a) * 1.56, netTop, Math.sin(a) * 1.56);
      addRod(group, materials.get('darkPlastic'), foot, head, 0.03, 8);
    }
    if (detail !== 'low') {
      const net = mesh(new THREE.CylinderGeometry(1.55, 1.5, netTop - top - 0.05, 48, 1, true), materials.get('netting'), false);
      net.position.y = (netTop + top) / 2;
      const uv = net.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 7);
      group.add(net);
    }
    const ringTop = mesh(new THREE.TorusGeometry(1.56, 0.015, 6, 64), materials.get('darkPlastic'));
    ringTop.rotation.x = Math.PI / 2;
    ringTop.position.y = netTop;
    group.add(ringTop);
    return group;
  },

  sandpit({ size = [2.2, 2.2] }, { materials }) {
    const [w, d] = size, h = 0.06, t = 0.09;
    const group = new THREE.Group();
    const timber = materials.get('timber');
    addBox(group, timber, w, h, t, [0, h / 2, -d / 2 + t / 2]);
    addBox(group, timber, w, h, t, [0, h / 2, d / 2 - t / 2]);
    addBox(group, timber, t, h, d - 2 * t, [-w / 2 + t / 2, h / 2, 0]);
    addBox(group, timber, t, h, d - 2 * t, [w / 2 - t / 2, h / 2, 0]);
    const sandGeo = boxUVsInMetres(new THREE.BoxGeometry(w - 2 * t, 0.035, d - 2 * t), w - 2 * t, 0.035, d - 2 * t, 1);
    const sand = mesh(sandGeo, materials.get('sand'), false);
    sand.position.y = 0.0175;
    group.add(sand);
    // a forgotten toy bucket and spade
    const bucket = mesh(lathe([[0.04, 0], [0.055, 0.09], [0.05, 0.09], [0.035, 0.005]], 16), materials.get('bucketBlue'));
    bucket.position.set(w * 0.22, 0.035, -d * 0.18);
    group.add(bucket);
    addBox(group, materials.get('lemon'), 0.05, 0.008, 0.2, [w * 0.12, 0.04, -d * 0.05], { rot: [0, 0.6, 0.1] });
    return group;
  },

  dogKennel(_, { materials }) {
    const group = new THREE.Group();
    const wood = materials.get('kennel');
    const w = 0.95, d = 0.8, h = 0.62;
    // front wall (faces +X) with an arched door, built as a shape with a hole
    const front = new THREE.Shape();
    front.moveTo(-d / 2, 0); front.lineTo(d / 2, 0); front.lineTo(d / 2, h); front.lineTo(0, h + 0.3); front.lineTo(-d / 2, h); front.closePath();
    const door = new THREE.Path();
    door.moveTo(-0.17, 0.04); door.lineTo(0.17, 0.04); door.lineTo(0.17, 0.32); door.absarc(0, 0.32, 0.17, 0, Math.PI, false); door.lineTo(-0.17, 0.04);
    front.holes.push(door);
    const frontGeo = new THREE.ExtrudeGeometry(front, { depth: 0.03, bevelEnabled: false, curveSegments: 12 });
    const uv = frontGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.6, uv.getY(i) / 0.6);
    const f = mesh(frontGeo, wood);
    f.rotation.y = Math.PI / 2;
    f.position.set(w / 2, 0, 0);
    group.add(f);
    const backShape = new THREE.Shape(front.getPoints());
    const back = mesh(new THREE.ExtrudeGeometry(backShape, { depth: 0.03, bevelEnabled: false }), wood);
    back.rotation.y = Math.PI / 2;
    back.position.set(-w / 2 + 0.03, 0, 0);
    group.add(back);
    addBox(group, wood, w - 0.06, h, 0.03, [0, h / 2, -d / 2 + 0.015]);
    addBox(group, wood, w - 0.06, h, 0.03, [0, h / 2, d / 2 - 0.015]);
    addBox(group, wood, w, 0.03, d, [0, 0.015, 0]);
    const roofMat = materials.get('roof');
    const slope = Math.atan2(0.3, d / 2), panel = Math.hypot(0.3, d / 2) + 0.08;
    addBox(group, roofMat, w + 0.12, 0.025, panel, [0, h + 0.16, -d / 4 - 0.02], { rot: [-slope, 0, 0] });
    addBox(group, roofMat, w + 0.12, 0.025, panel, [0, h + 0.16, d / 4 + 0.02], { rot: [slope, 0, 0] });
    // water bowl
    const bowl = mesh(lathe([[0.05, 0], [0.1, 0.005], [0.11, 0.05], [0.1, 0.05], [0.09, 0.012]], 20), materials.get('stainless'));
    bowl.position.set(w / 2 + 0.3, 0, 0.28);
    group.add(bowl);
    return group;
  },

  woodpile(_, { materials, detail }) {
    const group = new THREE.Group();
    const r = rng(55);
    const side = materials.get('firewood'), end = materials.get('logEnd');
    const sideGeo = new THREE.CylinderGeometry(1, 1, 0.56, detail === 'low' ? 6 : 9, 1, true).rotateX(Math.PI / 2);
    const capGeo = new THREE.CircleGeometry(1, detail === 'low' ? 6 : 9);
    const rows = 5, perRow = 9;
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < perRow - (row % 2); i++) {
        const radius = 0.065 + r() * 0.025;
        const x = -0.72 + (i + (row % 2) * 0.5) * 0.17 + (r() - 0.5) * 0.02;
        const y = 0.08 + row * 0.155 + (r() - 0.5) * 0.02;
        const z = (r() - 0.5) * 0.06;
        const log = mesh(sideGeo, side);
        log.scale.set(radius, radius, 1);
        log.position.set(x, y, z);
        log.rotation.z = r() * Math.PI;
        group.add(log);
        for (const s of [-1, 1]) {
          const cap = mesh(capGeo, end, false);
          cap.scale.set(radius, radius, 1);
          cap.position.set(x, y, z + s * 0.28);
          if (s < 0) cap.rotation.y = Math.PI;
          group.add(cap);
        }
      }
    }
    for (const x of [-0.82, 0.82]) addBox(group, materials.get('timber'), 0.07, 0.9, 0.07, [x, 0.45, 0]);
    return group;
  },

  brickPallet(_, { materials }) {
    const group = new THREE.Group();
    group.add(mesh(palletGeometry(), materials.get('timber')));
    // stacked bricks: brick texture mapped so courses are 86 mm and bricks 230 mm
    const w = 1.1, h = 0.62, d = 0.94;
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], per = uv.count / 6;
    for (let f = 0; f < 6; f++) for (let i = 0; i < per; i++) { const k = f * per + i; uv.setXY(k, (uv.getX(k) * faces[f][0]) / 0.47, (uv.getY(k) * faces[f][1]) / 0.34); }
    const bricks = mesh(g, materials.get('brick'));
    bricks.position.y = 0.144 + h / 2;
    group.add(bricks);
    // plastic strapping
    for (const x of [-0.3, 0.3]) addBox(group, materials.get('darkPlastic'), 0.02, h + 0.01, d + 0.01, [x, 0.144 + h / 2, 0]);
    return group;
  },

  bbq(_, { materials }) {
    const group = new THREE.Group();
    const body = materials.get('bbqBody'), steel = materials.get('stainless'), dark = materials.get('darkPlastic');
    // trolley cabinet on castors
    addBox(group, body, 0.82, 0.62, 0.52, [0, 0.38, 0], { round: 0.01 });
    addBox(group, steel, 0.38, 0.5, 0.01, [-0.2, 0.39, -0.265]);
    addBox(group, steel, 0.38, 0.5, 0.01, [0.2, 0.39, -0.265]);
    for (const x of [-0.36, 0.36]) for (const z of [-0.22, 0.22]) {
      const castor = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.025, 12).rotateZ(Math.PI / 2), dark);
      castor.position.set(x, 0.035, z);
      group.add(castor);
    }
    // cooktop, control panel and knobs, hood with a thermometer and handle
    addBox(group, body, 0.86, 0.1, 0.56, [0, 0.74, 0]);
    addBox(group, steel, 0.86, 0.09, 0.02, [0, 0.73, -0.29], { rot: [-0.3, 0, 0] });
    for (let i = 0; i < 4; i++) {
      const knob = mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.025, 14).rotateX(Math.PI / 2), dark);
      knob.position.set(-0.3 + i * 0.2, 0.73, -0.31);
      group.add(knob);
    }
    const hood = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.84, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), body);
    hood.scale.set(1, 0.85, 1);
    hood.position.set(0, 0.79, 0.02);
    group.add(hood);
    addRod(group, steel, v3(-0.25, 0.92, -0.24), v3(0.25, 0.92, -0.24), 0.012, 8);
    const thermo = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 16).rotateX(Math.PI / 2), steel);
    thermo.position.set(0, 0.98, -0.2);
    group.add(thermo);
    // side shelves and the gas bottle
    addBox(group, steel, 0.22, 0.02, 0.5, [-0.54, 0.78, 0]);
    addBox(group, steel, 0.22, 0.02, 0.5, [0.54, 0.78, 0]);
    const bottle = mesh(lathe([[0.0, 0], [0.14, 0.0], [0.15, 0.03], [0.15, 0.42], [0.12, 0.48], [0.05, 0.5], [0.04, 0.56], [0.0, 0.56]], 20), materials.get('gasBottle'));
    bottle.position.set(0.56, 0, 0.02);
    group.add(bottle);
    const valve = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), materials.get('jerryRed'));
    valve.position.set(0.56, 0.58, 0.02);
    group.add(valve);
    return group;
  },

  outdoorTable(_, { materials }) {
    const group = new THREE.Group();
    const timber = materials.get('timber');
    // top: five planks; benches: two planks each
    for (let i = 0; i < 5; i++) addBox(group, timber, 1.8, 0.035, 0.15, [0, 0.725, -0.32 + i * 0.16], { round: 0.006 });
    for (const z of [-0.62, 0.62]) for (const k of [-0.07, 0.07]) addBox(group, timber, 1.8, 0.035, 0.13, [0, 0.425, z + k], { round: 0.006 });
    // A-frame legs and bearers at each end
    for (const x of [-0.72, 0.72]) {
      addBox(group, timber, 0.07, 0.05, 1.5, [x, 0.38, 0]);
      addBox(group, timber, 0.07, 0.05, 0.8, [x, 0.69, 0]);
      for (const s of [-1, 1]) {
        addRod(group, timber, v3(x, 0, s * 0.68), v3(x, 0.71, s * 0.18), 0.032, 4);
      }
    }
    addBox(group, timber, 1.3, 0.05, 0.07, [0, 0.36, 0]);
    return group;
  },
};
