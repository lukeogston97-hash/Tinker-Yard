// What every prop looks like. One builder per type in config/props.js; each
// returns an Object3D with its origin on the ground at the placement point.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { boxUVsInMetres } from './materials.js';
import { buildShed } from './shed.js';
import { rng } from '../core/math.js';

/**
 * @typedef {import('./materials.js').Materials} Materials
 * @typedef {{ materials: Materials, detail: 'low' | 'medium' | 'high' }} BuildContext
 * @typedef {(params: Record<string, any>, ctx: BuildContext) => THREE.Object3D} Builder
 */

/** @param {THREE.BufferGeometry} g @param {THREE.Material} m @param {boolean} [cast] */
function mesh(g, m, cast = true) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}

/** Corrugated sheet in the XY plane, ribs vertical. @param {number} w @param {number} h @param {number} pitch @param {number} depth */
function corrugated(w, h, pitch = 0.19, depth = 0.014) {
  const ribs = Math.max(1, Math.round(w / pitch));
  const g = new THREE.PlaneGeometry(w, h, ribs * 6, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + w / 2;
    const phase = ((x / pitch) % 1 + 1) % 1;
    // trapezoidal rib: flat pan, slope, crown
    const rib = phase < 0.35 ? 0 : phase < 0.5 ? (phase - 0.35) / 0.15 : phase < 0.85 ? 1 : 1 - (phase - 0.85) / 0.15;
    p.setZ(i, rib * depth);
  }
  g.computeVertexNormals();
  return g;
}

/** @type {Record<string, Builder>} */
const BUILDERS = {
  slab({ size = [4, 3], height = 0.03 }, { materials }) {
    const [w, d] = size;
    const g = boxUVsInMetres(new THREE.BoxGeometry(w, height, d), w, height, d, 2);
    g.translate(0, height / 2, 0);
    return mesh(g, materials.get('concrete'), false);
  },

  fence({ length = 2.4, height = 1.8 }, { materials }) {
    const group = new THREE.Group();
    const sheet = mesh(corrugated(length, height), materials.get('colorbond'));
    sheet.position.y = height / 2;
    group.add(sheet);
    const rail = mesh(new THREE.BoxGeometry(length, 0.05, 0.06), materials.get('steel'));
    rail.position.set(0, height + 0.02, 0.01);
    group.add(rail);
    const posts = Math.floor(length / 2.4);
    const postGeo = new THREE.BoxGeometry(0.05, height + 0.05, 0.05);
    for (let i = 0; i <= posts; i++) {
      const post = mesh(postGeo, materials.get('steel'));
      post.position.set(-length / 2 + (i * length) / Math.max(1, posts), (height + 0.05) / 2, 0.03);
      group.add(post);
    }
    return group;
  },

  houseWall({ length = 10, height = 2.7 }, { materials }) {
    const group = new THREE.Group();
    // brick face towards the yard (-Z), mapped in metres: tile = 0.47 x 0.34 m
    const face = new THREE.PlaneGeometry(length, height);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * length) / 0.47, (uv.getY(i) * height) / 0.34);
    face.rotateY(Math.PI);
    const brick = mesh(face, materials.get('brick'));
    brick.position.set(0, height / 2, -0.121);
    group.add(brick);
    const core = mesh(new THREE.BoxGeometry(length, height, 0.24), materials.get('fascia'));
    core.position.y = height / 2;
    group.add(core);
    // sliding door and a window: dark glass in white frames
    /** @param {number} x @param {number} y @param {number} w @param {number} h */
    const opening = (x, y, w, h) => {
      const frame = mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.06), materials.get('fascia'));
      frame.position.set(x, y + h / 2, -0.14);
      const glass = mesh(new THREE.BoxGeometry(w, h, 0.02), materials.get('glass'), false);
      glass.position.set(x, y + h / 2, -0.175);
      const mullion = mesh(new THREE.BoxGeometry(0.05, h, 0.03), materials.get('fascia'));
      mullion.position.set(x, y + h / 2, -0.19);
      group.add(frame, glass, mullion);
    };
    opening(-2.2, 0.02, 2.4, 2.1);
    opening(4.6, 1.0, 1.8, 1.1);
    opening(-8.0, 1.0, 1.4, 1.1);
    // eave, gutter and roof
    const eave = mesh(new THREE.BoxGeometry(length + 0.4, 0.06, 0.7), materials.get('fascia'));
    eave.position.set(0, height + 0.03, -0.3);
    const gutter = mesh(new THREE.BoxGeometry(length + 0.4, 0.12, 0.12), materials.get('fascia'));
    gutter.position.set(0, height + 0.02, -0.66);
    const roof = mesh(new THREE.BoxGeometry(length + 0.4, 0.04, 4), materials.get('roof'));
    roof.position.set(0, height + 0.75, 1.3);
    roof.rotation.x = -0.4;
    group.add(eave, gutter, roof);
    return group;
  },

  ramp({ length = 0.9, width = 0.6, height = 0.18 }, { materials }) {
    const s = new THREE.Shape();
    s.moveTo(-length / 2, 0); s.lineTo(length / 2, 0); s.lineTo(length / 2, height); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
    g.translate(0, 0, -width / 2);
    // plywood grain along the ramp
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.6, uv.getY(i) / 0.6);
    return mesh(g, materials.get('plywood'));
  },

  palletStack({ count = 2 }, { materials }) {
    const group = new THREE.Group();
    const pallet = palletGeometry();
    for (let i = 0; i < count; i++) {
      const p = mesh(pallet, materials.get('timber'));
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
    return group;
  },

  tyreStack({ count = 3 }, { materials }) {
    const group = new THREE.Group();
    const pts = [[0.2, -0.1], [0.27, -0.105], [0.32, -0.085], [0.33, 0], [0.32, 0.085], [0.27, 0.105], [0.2, 0.1]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const tyre = new THREE.LatheGeometry(pts, 36);
    for (let i = 0; i < count; i++) {
      const t = mesh(tyre, materials.get('rubber'));
      t.position.set((i % 2) * 0.02, 0.105 + i * 0.21, 0);
      group.add(t);
    }
    return group;
  },

  gardenBed({ size = [4, 1], hedge = false }, { materials, detail }) {
    const [w, d] = size, h = 0.22, t = 0.1;
    const group = new THREE.Group();
    const sleeper = (/** @type {number} */ sw, /** @type {number} */ sd, /** @type {number} */ x, /** @type {number} */ z) => {
      const s = mesh(boxUVsInMetres(new THREE.BoxGeometry(sw, h, sd), sw, h, sd, 1), materials.get('timber'));
      s.position.set(x, h / 2, z);
      group.add(s);
    };
    sleeper(w, t, 0, -d / 2 + t / 2);
    sleeper(w, t, 0, d / 2 - t / 2);
    sleeper(t, d - 2 * t, -w / 2 + t / 2, 0);
    sleeper(t, d - 2 * t, w / 2 - t / 2, 0);
    const soil = mesh(new THREE.BoxGeometry(w - 2 * t, 0.02, d - 2 * t), materials.get('soil'), false);
    soil.position.y = h - 0.03;
    group.add(soil);
    const r = rng(Math.round(w * 100 + d * 10));
    // a hedge is a dense row of big shrubs that hides the fence; otherwise a few small ones
    const spacing = hedge ? 0.6 : 0.55;
    const shrubs = Math.ceil(w / (detail === 'low' ? spacing * 2 : spacing));
    const blob = new THREE.IcosahedronGeometry(1, hedge ? 2 : 1);
    for (let i = 0; i < shrubs; i++) {
      const s = mesh(blob, materials.get(r() < 0.5 ? 'leaves' : 'leavesLight'));
      const size = hedge ? 0.45 + r() * 0.35 : 0.22 + r() * 0.3;
      s.scale.set(size * (1 + r() * 0.4), size * (hedge ? 1 + r() * 0.4 : 0.8 + r() * 0.6), size);
      const along = -w / 2 + t + 0.25 + (hedge ? (i + r() * 0.6) / shrubs : r()) * (w - 2 * t - 0.5);
      s.position.set(along, h + size * (hedge ? 0.9 : 0.6), (r() - 0.5) * (d - 2 * t - 0.3));
      group.add(s);
    }
    return group;
  },

  gumTree(_, { materials, detail }) {
    const group = new THREE.Group();
    const trunk = mesh(new THREE.CylinderGeometry(0.14, 0.26, 5.2, 14), materials.get('bark'));
    trunk.position.y = 2.6;
    trunk.rotation.z = 0.04;
    group.add(trunk);
    for (const [ry, rz, len] of [[0.4, 0.7, 2.2], [2.5, 0.6, 2], [4.3, 0.75, 1.8]]) {
      const b = mesh(new THREE.CylinderGeometry(0.05, 0.1, len, 8), materials.get('bark'));
      b.position.set(Math.cos(ry) * 0.5, 4.2 + Math.sin(ry) * 0.2, Math.sin(ry) * 0.5);
      b.rotation.set(0, ry, rz);
      group.add(b);
    }
    const r = rng(13);
    const blob = new THREE.IcosahedronGeometry(1, detail === 'high' ? 2 : 1);
    const clumps = detail === 'low' ? 10 : 22;
    for (let i = 0; i < clumps; i++) {
      const c = mesh(blob, materials.get(r() < 0.55 ? 'leaves' : 'leavesLight'));
      const s = 0.9 + r() * 1.0;
      c.scale.set(s * 1.2, s * 0.75, s);
      c.position.set((r() - 0.5) * 5, 5.4 + r() * 2.6, (r() - 0.5) * 5);
      group.add(c);
    }
    return group;
  },

  hillsHoist(_, { materials }) {
    const group = new THREE.Group();
    const pole = mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 12), materials.get('galv'));
    pole.position.y = 1.1;
    group.add(pole);
    for (let i = 0; i < 4; i++) {
      const arm = mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 6), materials.get('galv'));
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      arm.position.set(Math.cos(a) * 0.72, 2.12, Math.sin(a) * 0.72);
      arm.rotation.set(0, -a, Math.PI / 2 - 0.12);
      group.add(arm);
    }
    const lines = [];
    for (let ring = 1; ring <= 4; ring++) {
      const rad = ring * 0.33;
      for (let i = 0; i < 4; i++) {
        const a0 = (i * Math.PI) / 2 + Math.PI / 4, a1 = a0 + Math.PI / 2;
        const y = 2.12 + ring * 0.04;
        lines.push(Math.cos(a0) * rad, y, Math.sin(a0) * rad, Math.cos(a1) * rad, y, Math.sin(a1) * rad);
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9a9d9f })));
    return group;
  },

  cone(_, { materials }) {
    const group = new THREE.Group();
    const base = mesh(new RoundedBoxGeometry(0.18, 0.016, 0.18, 2, 0.004), materials.get('cone'));
    base.position.y = 0.008;
    const body = mesh(new THREE.CylinderGeometry(0.012, 0.068, 0.26, 20), materials.get('cone'));
    body.position.y = 0.146;
    const stripe = mesh(new THREE.CylinderGeometry(0.033, 0.047, 0.05, 20), materials.get('coneStripe'));
    stripe.position.y = 0.17;
    group.add(base, body, stripe);
    return group;
  },

  brick(_, { materials }) {
    return mesh(new RoundedBoxGeometry(0.23, 0.076, 0.11, 2, 0.004), materials.get('brickLoose'));
  },

  ball(_, { materials }) {
    const b = mesh(new THREE.SphereGeometry(0.11, 24, 16), materials.get('ball'));
    b.position.y = 0.11;
    return b;
  },

  shed: (_, ctx) => buildShed(ctx),
};

/** @type {THREE.BufferGeometry | null} */
let palletCache = null;
/** One Australian-style pallet, 1.2 m x 1.0 m x 144 mm, as a single geometry. */
function palletGeometry() {
  if (palletCache) return palletCache;
  const boxes = [];
  for (let i = 0; i < 7; i++) boxes.push({ s: [0.13, 0.022, 1.0], p: [-0.54 + i * 0.18, 0.133, 0] }); // top deck
  for (let i = 0; i < 3; i++) boxes.push({ s: [0.13, 0.018, 1.0], p: [-0.5 + i * 0.5, 0.009, 0] }); // bottom boards
  for (const z of [-0.44, 0, 0.44]) boxes.push({ s: [1.2, 0.1, 0.09], p: [0, 0.07, z] }); // bearers
  const parts = boxes.map(({ s, p }) => boxUVsInMetres(new THREE.BoxGeometry(...s), s[0], s[1], s[2], 0.6).translate(p[0], p[1], p[2]).toNonIndexed());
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

/**
 * @param {string} typeKey
 * @param {Record<string, any>} params
 * @param {BuildContext} ctx
 */
export function buildProp(typeKey, params, ctx) {
  const builder = BUILDERS[typeKey];
  if (!builder) throw new Error(`No look for prop type "${typeKey}"`);
  return builder(params, ctx);
}
