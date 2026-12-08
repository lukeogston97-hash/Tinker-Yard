// Looks for the loose things the physics moves. These are drawn instanced
// (one draw per material for every copy), so keep them to plain meshes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { boxUVsInMetres } from '../materials.js';
import { mesh, addBox, addRod, lathe, v3 } from './parts.js';
import { tyreGeometry } from './play.js';

/** @typedef {import('./index.js').Builder} Builder */

/** @type {Record<string, Builder>} */
export const LOOSE = {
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
    const b = mesh(new RoundedBoxGeometry(0.23, 0.076, 0.11, 2, 0.004), materials.get('brickLoose'));
    b.position.y = 0.038;
    return b;
  },

  plank(_, { materials }) {
    const g = boxUVsInMetres(new RoundedBoxGeometry(1.4, 0.035, 0.19, 2, 0.004), 1.4, 0.035, 0.19, 0.8);
    const p = mesh(g, materials.get('timber'));
    p.position.y = 0.0175;
    return p;
  },

  soccerBall(_, { materials }) {
    const b = mesh(new THREE.SphereGeometry(0.11, 32, 20), materials.get('soccer'));
    b.position.y = 0.11;
    return b;
  },

  footy(_, { materials }) {
    const group = new THREE.Group();
    const ball = mesh(new THREE.SphereGeometry(0.085, 28, 18), materials.get('leather'));
    ball.scale.set(1.7, 1, 1);
    ball.position.y = 0.085;
    group.add(ball);
    addBox(group, materials.get('lace'), 0.09, 0.006, 0.012, [0, 0.169, 0]);
    for (let i = 0; i < 4; i++) addBox(group, materials.get('lace'), 0.006, 0.005, 0.03, [-0.033 + i * 0.022, 0.169, 0]);
    return group;
  },

  tennisBall(_, { materials }) {
    const b = mesh(new THREE.SphereGeometry(0.033, 16, 12), materials.get('tennis'));
    b.position.y = 0.033;
    return b;
  },

  tyre(_, { materials }) {
    const t = mesh(tyreGeometry(0.32, 0.2), materials.get('tyreWall'));
    t.position.y = 0.1;
    return t;
  },

  bucket({ colour = 'red' }, { materials }) {
    const group = new THREE.Group();
    const m = materials.get(colour === 'blue' ? 'bucketBlue' : 'bucketRed');
    group.add(mesh(lathe([[0, 0.004], [0.115, 0], [0.145, 0.28], [0.152, 0.285], [0.148, 0.29], [0.138, 0.285], [0.108, 0.012], [0, 0.012]], 28), m));
    const handle = mesh(new THREE.TorusGeometry(0.145, 0.005, 6, 24, Math.PI), materials.get('galv'));
    handle.position.y = 0.27;
    handle.rotation.y = Math.PI / 2;
    group.add(handle);
    return group;
  },

  cardboardBox({ size = [0.42, 0.3, 0.32] }, { materials }) {
    const [w, h, d] = size;
    const b = mesh(new THREE.BoxGeometry(w, h, d), materials.get('cardboard'));
    b.position.y = h / 2;
    return b;
  },

  // White monobloc chair, facing +Z
  plasticChair(_, { materials }) {
    const group = new THREE.Group();
    const m = materials.get('chair');
    addBox(group, m, 0.46, 0.035, 0.42, [0, 0.44, 0.03], { round: 0.015 });
    // back panel, curved to wrap round the sitter and leaning back
    const backGeo = new THREE.BoxGeometry(0.44, 0.4, 0.028, 10, 1, 1);
    const bp = backGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const a = bp.getX(i) / 0.45, radius = 0.45 - bp.getZ(i);
      bp.setXYZ(i, Math.sin(a) * radius, bp.getY(i), 0.45 - Math.cos(a) * radius);
    }
    backGeo.computeVertexNormals();
    const back = mesh(backGeo, m);
    back.position.set(0, 0.68, -0.2);
    back.rotation.x = -0.14;
    group.add(back);
    // splayed legs and armrests
    for (const x of [-0.2, 0.2]) for (const z of [-0.17, 0.21]) addRod(group, m, v3(x * 1.12, 0, z * 1.12), v3(x, 0.43, z), 0.02, 8, 0.026);
    for (const x of [-0.24, 0.24]) addRod(group, m, v3(x, 0.62, -0.15), v3(x, 0.6, 0.17), 0.018, 8);
    return group;
  },

  esky(_, { materials }) {
    const group = new THREE.Group();
    addBox(group, materials.get('eskyBlue'), 0.56, 0.32, 0.38, [0, 0.16, 0], { round: 0.025 });
    addBox(group, materials.get('eskyWhite'), 0.58, 0.08, 0.4, [0, 0.36, 0], { round: 0.025 });
    for (const x of [-0.29, 0.29]) addBox(group, materials.get('eskyWhite'), 0.025, 0.05, 0.16, [x, 0.27, 0], { round: 0.008 });
    addBox(group, materials.get('darkPlastic'), 0.08, 0.02, 0.012, [0, 0.33, -0.2]);
    return group;
  },

  jerryCan(_, { materials }) {
    const group = new THREE.Group();
    const red = materials.get('jerryRed');
    addBox(group, red, 0.36, 0.42, 0.17, [0, 0.21, 0], { round: 0.025 });
    for (const x of [-0.08, 0, 0.08]) addBox(group, red, 0.03, 0.06, 0.03, [x, 0.45, 0], { round: 0.008 });
    addBox(group, red, 0.22, 0.025, 0.03, [0, 0.48, 0], { round: 0.008 });
    const cap = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 12), materials.get('lemon'));
    cap.position.set(0.14, 0.45, 0);
    cap.rotation.z = -0.5;
    group.add(cap);
    return group;
  },

  // Front faces -Z, hinge and wheels at the back (+Z)
  wheelieBin({ lid = 'red' }, { materials }) {
    const group = new THREE.Group();
    const lidMat = materials.get(lid === 'yellow' ? 'binYellow' : lid === 'green' ? 'binGreen' : 'binRed');
    const body = new RoundedBoxGeometry(0.58, 0.96, 0.72, 2, 0.03);
    const p = body.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 0.48) / 0.96; // narrower at the bottom
      const k = 0.88 + 0.12 * t;
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    body.computeVertexNormals();
    const b = mesh(body, materials.get('binBody'));
    b.position.y = 0.5;
    group.add(b);
    addBox(group, lidMat, 0.62, 0.045, 0.78, [0, 1.0, -0.02], { round: 0.015 });
    addRod(group, materials.get('binBody'), v3(-0.25, 0.95, 0.38), v3(0.25, 0.95, 0.38), 0.025, 8); // handle
    for (const x of [-0.27, 0.27]) {
      const wheel = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 18).rotateZ(Math.PI / 2), materials.get('tyreWall'));
      wheel.position.set(x, 0.1, 0.3);
      group.add(wheel);
    }
    return group;
  },
};
