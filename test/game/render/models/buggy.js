// The 1/10 4WD buggy model. Built in code so liveries and detail level are
// parameters. Matches the physics in config/vehicles.js: +X forward, +Z right,
// wheels at x = +/-0.145, z = +/-0.124, radius 0.056.
import * as THREE from 'three';
import * as TX from '../textures.js';

const AXLE = 0.057; // wheel centre height above the ground at rest, in the static model

/** @typedef {import('../../config/vehicles.js').Livery} Livery */

/** Materials shared by every buggy, plus per-livery accent materials. */
class BuggyMaterials {
  constructor() {
    this.rubber = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.86 });
    this.knob = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.8 });
    this.rim = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.42, metalness: 0.05 });
    this.rimInner = new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.6 });
    this.alu = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.32, metalness: 0.9 });
    this.anodGrey = new THREE.MeshStandardMaterial({ color: 0x5b6068, roughness: 0.26, metalness: 0.95 });
    this.chrome = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.07, metalness: 1 });
    this.plastic = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.55 });
    this.red = new THREE.MeshStandardMaterial({ color: 0xd8261c, roughness: 0.4 });
    const carbon = TX.carbonTexture().clone();
    carbon.repeat.set(4, 4);
    carbon.needsUpdate = true;
    this.carbon = new THREE.MeshPhysicalMaterial({ map: carbon, roughness: 0.35, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08 });
    this.paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
    this.wing = new THREE.MeshPhysicalMaterial({ color: 0x1b1d21, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
    /** @type {Map<number, THREE.MeshStandardMaterial>} */
    this.anodised = new Map();
    /** @type {Map<number, THREE.MeshPhysicalMaterial>} */
    this.painted = new Map();
  }

  /** Anodised metal in a livery accent colour. @param {number} color */
  accent(color) {
    let m = this.anodised.get(color);
    if (!m) this.anodised.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.75 })));
    return m;
  }

  /** Glossy paint in a livery accent colour. @param {number} color */
  gloss(color) {
    let m = this.painted.get(color);
    if (!m) this.painted.set(color, (m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 })));
    return m;
  }
}

/** @type {BuggyMaterials | null} */
let shared = null;
const mats = () => (shared ??= new BuggyMaterials());

const smooth = (/** @type {number} */ e0, /** @type {number} */ e1, /** @type {number} */ x) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Cosine interpolation through control points. @param {number[]} ts @param {number[]} vs */
function curve(ts, vs) {
  return (/** @type {number} */ t) => {
    if (t <= ts[0]) return vs[0];
    for (let i = 0; i < ts.length - 1; i++) {
      if (t <= ts[i + 1]) {
        const u = (t - ts[i]) / (ts[i + 1] - ts[i]);
        return vs[i] + (vs[i + 1] - vs[i]) * (1 - Math.cos(u * Math.PI)) / 2;
      }
    }
    return vs[vs.length - 1];
  };
}

/** @type {Map<string, THREE.BufferGeometry>} */
const shellCache = new Map();

/** Lofted body shell with the livery painted into vertex colours. @param {Livery} livery */
function shellGeometry(livery) {
  const key = `${livery.base}-${livery.stripe}-${livery.lower}-${livery.accent}`;
  const hit = shellCache.get(key);
  if (hit) return hit;
  const xs = -0.19, xe = 0.19, NX = 72, NA = 48;
  const tC = [0, 0.12, 0.32, 0.5, 0.62, 0.76, 0.9, 1];
  const width = curve(tC, [0.05, 0.062, 0.071, 0.074, 0.07, 0.06, 0.044, 0.02]);
  const height = curve(tC, [0.036, 0.05, 0.06, 0.072, 0.082, 0.058, 0.032, 0.01]);
  const base = curve(tC, [0.054, 0.048, 0.043, 0.042, 0.042, 0.044, 0.046, 0.05]);
  const base3 = new THREE.Color(livery.base), stripe = new THREE.Color(livery.stripe);
  const lower = new THREE.Color(livery.lower), accent = new THREE.Color(livery.accent), glass = new THREE.Color(0x0f1419);
  const c = new THREE.Color();
  const pos = [], col = [], idx = [];
  const n = 2.5, a0 = -0.32, a1 = Math.PI + 0.32;
  for (let i = 0; i <= NX; i++) {
    const t = i / NX, x = xs + (xe - xs) * t;
    const w = width(t), h = height(t), b = base(t);
    for (let j = 0; j <= NA; j++) {
      const phi = a0 + (a1 - a0) * (j / NA);
      const cs = Math.cos(phi), sn = Math.sin(phi);
      const z = w * Math.sign(cs) * Math.abs(cs) ** (2 / n);
      const y = b + h * Math.sign(sn) * Math.abs(sn) ** (2 / n);
      pos.push(x, y, z);
      const zr = Math.abs(z) / w, yr = (y - b) / h;
      const pin = smooth(0.2, 0.235, yr) * (1 - smooth(0.265, 0.3, yr));
      const low = 1 - smooth(0.2, 0.235, yr);
      const band = (1 - smooth(0.22, 0.27, zr)) * smooth(0.25, 0.4, yr);
      const win = smooth(0.5, 0.55, t) * (1 - smooth(0.73, 0.78, t)) * (1 - smooth(0.7, 0.8, zr)) * smooth(0.45, 0.6, yr);
      const nose = smooth(0.9, 0.93, t);
      c.copy(base3).lerp(stripe, Math.max(band * (1 - win), nose * 0.95)).lerp(lower, low).lerp(accent, pin).lerp(glass, win);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < NA; j++) {
      const a = i * (NA + 1) + j, b2 = a + NA + 1;
      idx.push(a, b2, a + 1, a + 1, b2, b2 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  shellCache.set(key, g);
  return g;
}

/** @type {Map<string, THREE.BufferGeometry>} */
const geoCache = new Map();
/** @param {string} key @param {() => THREE.BufferGeometry} make */
const geo = (key, make) => {
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = make()));
  return g;
};

/**
 * One wheel: knobbly pin tyre on a six-spoke dish rim, axle along Z, outer face +Z.
 * @param {number} accent livery accent colour for the hub nut
 * @param {boolean} knobs full tread detail
 */
export function createWheel(accent, knobs = true) {
  const m = mats();
  const R = 0.0565, half = 0.0225;
  const g = new THREE.Group();
  const carcass = geo('carcass', () => {
    const pts = [[0.041, -half], [0.0495, -0.0229], [0.0542, -0.0217], [0.0561, -0.0185], [R, -0.012],
      [R, 0], [R, 0.012], [0.0561, 0.0185], [0.0542, 0.0217], [0.0495, 0.0229], [0.041, half]].map(([r, y]) => new THREE.Vector2(r, y));
    const lathe = new THREE.LatheGeometry(pts, 56);
    lathe.rotateX(Math.PI / 2);
    return lathe;
  });
  g.add(new THREE.Mesh(carcass, m.rubber));
  if (knobs) {
    const rows = 34, lanes = [[-0.0158, -0.0053, 0.0053, 0.0158], [-0.0105, 0, 0.0105]];
    const inst = new THREE.InstancedMesh(geo('knob', () => new THREE.BoxGeometry(0.0072, 0.0052, 0.0082)), m.knob, 160);
    const mat4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), zAxis = new THREE.Vector3(0, 0, 1);
    let k = 0;
    for (let i = 0; i < rows; i++) {
      const a = (i / rows) * Math.PI * 2;
      q.setFromAxisAngle(zAxis, a - Math.PI / 2);
      for (const z of lanes[i % 2]) {
        p.set(Math.cos(a) * (R + 0.0021), Math.sin(a) * (R + 0.0021), z);
        inst.setMatrixAt(k++, mat4.compose(p, q, s));
      }
    }
    inst.count = k;
    g.add(inst);
  }
  g.add(new THREE.Mesh(geo('dish', () => new THREE.CylinderGeometry(0.0395, 0.0395, 0.042, 40, 1, true).rotateX(Math.PI / 2)), m.rimInner));
  g.add(new THREE.Mesh(geo('face', () => new THREE.CylinderGeometry(0.0392, 0.0392, 0.003, 40).rotateX(Math.PI / 2).translate(0, 0, 0.008)), m.rimInner));
  g.add(new THREE.Mesh(geo('lip', () => new THREE.TorusGeometry(0.0388, 0.0022, 8, 48).translate(0, 0, 0.0205)), m.rim));
  const spokes = geo('spokes', () => {
    const parts = [];
    for (let i = 0; i < 6; i++) parts.push(new THREE.BoxGeometry(0.031, 0.0072, 0.007).translate(0.019, 0, 0.0145).rotateZ((i / 6) * Math.PI * 2));
    return mergeSimple(parts);
  });
  g.add(new THREE.Mesh(spokes, m.rim));
  g.add(new THREE.Mesh(geo('hub', () => new THREE.CylinderGeometry(0.0088, 0.0088, 0.008, 20).rotateX(Math.PI / 2).translate(0, 0, 0.016)), m.rim));
  g.add(new THREE.Mesh(geo('nut', () => new THREE.CylinderGeometry(0.0062, 0.0062, 0.007, 6).rotateX(Math.PI / 2).translate(0, 0, 0.0215)), m.accent(accent)));
  g.traverse((o) => { if (/** @type {THREE.Mesh} */ (o).isMesh) o.castShadow = true; });
  return g;
}

/**
 * Merges plain non-indexed-compatible geometries (same attributes) into one.
 * @param {THREE.BufferGeometry[]} parts
 */
function mergeSimple(parts) {
  const positions = [], normals = [], indices = [];
  let offset = 0;
  for (const p of parts) {
    const pg = p.index ? p : p;
    positions.push(...pg.attributes.position.array);
    normals.push(...pg.attributes.normal.array);
    const idx = pg.index ? [...pg.index.array] : [...Array(pg.attributes.position.count).keys()];
    indices.push(...idx.map((i) => i + offset));
    offset += pg.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(indices);
  return g;
}

/** @param {THREE.Vector3} a @param {THREE.Vector3} b @param {number} r @param {THREE.Material} m @param {number} [seg] */
function rod(a, b, r, m, seg = 10) {
  const d = new THREE.Vector3().subVectors(b, a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return mesh;
}

/** @param {THREE.Vector3} bottom @param {THREE.Vector3} top @param {THREE.Material} springMat */
function shock(bottom, top, springMat) {
  const m = mats();
  const g = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(top, bottom), len = dir.length(), up = dir.clone().normalize();
  const at = (/** @type {number} */ f) => bottom.clone().addScaledVector(up, len * f);
  g.add(rod(at(0), at(0.42), 0.0019, m.chrome), rod(at(0.38), at(0.98), 0.0068, m.anodGrey, 16), rod(at(0.9), at(1), 0.0078, springMat, 16));
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  const coils = 7, pts = [];
  for (let i = 0; i <= coils * 16; i++) {
    const t = i / (coils * 16), ang = t * coils * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * 0.0093, len * (0.12 + t * 0.78), Math.sin(ang) * 0.0093).applyQuaternion(q).add(bottom));
  }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), coils * 16, 0.00125, 6, false), springMat));
  return g;
}

/** Carbon shock tower plate (width along Z, thickness along X). */
function towerGeometry(/** @type {number} */ bottomW, /** @type {number} */ topW, /** @type {number} */ y0, /** @type {number} */ y1) {
  const s = new THREE.Shape(), r = 0.006;
  s.moveTo(-bottomW / 2, y0); s.lineTo(bottomW / 2, y0); s.lineTo(topW / 2, y1 - r);
  s.quadraticCurveTo(topW / 2, y1, topW / 2 - r, y1); s.lineTo(-topW / 2 + r, y1);
  s.quadraticCurveTo(-topW / 2, y1, -topW / 2, y1 - r); s.lineTo(-bottomW / 2, y0);
  for (const hz of [-topW * 0.4, topW * 0.4, 0]) {
    const h = new THREE.Path(); h.absarc(hz, y1 - 0.012 - (hz === 0 ? 0.02 : 0), hz === 0 ? 0.009 : 0.0026, 0, Math.PI * 2, true); s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false, curveSegments: 10 });
  g.rotateY(Math.PI / 2);
  return g;
}

/**
 * Builds a buggy. The chassis group has its origin on the ground between the
 * axles; wheels are separate so the view can steer, spin and drop them.
 * @param {Livery} livery
 * @param {{ knobs?: boolean, steer?: number }} [opts] steer: front wheel angle for a static model
 */
export function createBuggy(livery, opts = {}) {
  const m = mats();
  const accent = m.accent(livery.accent);
  const chassis = new THREE.Group();
  const add = (/** @type {THREE.Object3D} */ o) => { chassis.add(o); return o; };

  const plate = new THREE.Shape();
  plate.moveTo(-0.19, -0.04); plate.lineTo(0.14, -0.052); plate.lineTo(0.2, -0.03); plate.lineTo(0.2, 0.03);
  plate.lineTo(0.14, 0.052); plate.lineTo(-0.19, 0.04); plate.lineTo(-0.2, 0); plate.closePath();
  add(new THREE.Mesh(geo('plate', () => new THREE.ExtrudeGeometry(plate, { depth: 0.004, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.0008, bevelSegments: 1 }).rotateX(Math.PI / 2).translate(0, 0.026, 0)), m.alu));
  add(new THREE.Mesh(geo('spine', () => new THREE.BoxGeometry(0.3, 0.012, 0.02).translate(0, 0.034, 0)), m.plastic));
  const motor = add(new THREE.Mesh(geo('motor', () => new THREE.CylinderGeometry(0.0175, 0.0175, 0.055, 24)), m.anodGrey));
  motor.rotation.x = Math.PI / 2; motor.position.set(-0.1, 0.062, -0.012);
  const fins = add(new THREE.Mesh(geo('fins', () => {
    const parts = [];
    for (let i = 0; i < 6; i++) parts.push(new THREE.CylinderGeometry(0.0205, 0.0205, 0.0022, 24).rotateX(Math.PI / 2).translate(0, 0, -0.03 + i * 0.008));
    return mergeSimple(parts.map((p) => p.toNonIndexed()));
  }), accent));
  fins.position.set(-0.1, 0.062, -0.006);
  add(new THREE.Mesh(geo('ftower', () => towerGeometry(0.07, 0.15, 0.04, 0.112).translate(0.112, 0, 0)), m.carbon));
  add(new THREE.Mesh(geo('rtower', () => towerGeometry(0.08, 0.17, 0.04, 0.118).translate(-0.118, 0, 0)), m.carbon));

  const track = 0.124;
  for (const [x, side, front] of /** @type {[number, number, boolean][]} */ ([[0.145, 1, true], [0.145, -1, true], [-0.145, 1, false], [-0.145, -1, false]])) {
    const arm = add(new THREE.Mesh(geo('arm', () => new THREE.BoxGeometry(0.034, 0.006, 0.062)), m.plastic));
    arm.position.set(x, 0.039, side * 0.069);
    add(rod(new THREE.Vector3(x, AXLE, side * 0.04), new THREE.Vector3(x, AXLE, side * (track - 0.02)), 0.0032, m.chrome));
    add(rod(new THREE.Vector3(x - Math.sign(x) * 0.006, 0.083, side * 0.03), new THREE.Vector3(x, 0.072, side * (track - 0.03)), 0.0018, m.anodGrey));
    const carrier = add(new THREE.Mesh(geo('carrier', () => new THREE.BoxGeometry(0.02, 0.034, 0.012)), m.plastic));
    carrier.position.set(x, AXLE, side * (track - 0.028));
    const towerX = front ? 0.11 : -0.116;
    add(shock(new THREE.Vector3(x + (front ? -0.012 : 0.012), 0.046, side * (track - 0.034)),
      new THREE.Vector3(towerX + (front ? -0.004 : 0.004), front ? 0.102 : 0.108, side * (front ? 0.06 : 0.07)), accent));
  }

  const shell = add(new THREE.Mesh(shellGeometry(livery), m.paint));
  shell.position.y = 0.006;

  const wingGeo = geo('wing', () => {
    const g = new THREE.BoxGeometry(0.078, 0.0022, 0.178, 12, 1, 6);
    const wp = g.attributes.position;
    for (let i = 0; i < wp.count; i++) { const x = wp.getX(i); wp.setY(i, wp.getY(i) - 6 * x * x); }
    g.computeVertexNormals();
    return g;
  });
  const wing = add(new THREE.Mesh(wingGeo, m.wing));
  wing.position.set(-0.196, 0.146, 0); wing.rotation.z = 0.2;
  for (const s of [-1, 1]) {
    const ep = add(new THREE.Mesh(geo('endplate', () => new THREE.BoxGeometry(0.084, 0.036, 0.0024)), m.gloss(livery.accent)));
    ep.position.set(-0.198, 0.14, s * 0.089); ep.rotation.z = 0.2;
    add(rod(new THREE.Vector3(-0.14, 0.09, s * 0.03), new THREE.Vector3(-0.19, 0.142, s * 0.034), 0.0022, m.plastic));
  }
  const bumper = add(new THREE.Mesh(geo('bumper', () => new THREE.BoxGeometry(0.022, 0.014, 0.12)), m.plastic));
  bumper.position.set(0.205, 0.034, 0);
  add(rod(new THREE.Vector3(-0.03, 0.09, 0.034), new THREE.Vector3(-0.034, 0.215, 0.036), 0.0016, m.plastic, 6));
  const cap = add(new THREE.Mesh(geo('cap', () => new THREE.SphereGeometry(0.0034, 10, 6)), m.red));
  cap.position.set(-0.034, 0.216, 0.036);
  chassis.traverse((o) => { if (/** @type {THREE.Mesh} */ (o).isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // wheels: pivot (steer) -> spinner (roll) -> wheel mesh (outer face out)
  const mounts = [[0.145, -track], [0.145, track], [-0.145, -track], [-0.145, track]];
  const wheels = mounts.map(([x, z], i) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, AXLE, z);
    const spinner = new THREE.Group();
    const wheel = createWheel(livery.accent, opts.knobs !== false);
    if (z < 0) wheel.rotation.y = Math.PI; // outer face towards the left side
    spinner.add(wheel);
    pivot.add(spinner);
    if (i < 2 && opts.steer) pivot.rotation.y = opts.steer;
    return { pivot, spinner };
  });
  return { chassis, wheels, axleHeight: AXLE };
}

/**
 * A static, all-in-one buggy (wheels attached), for display on the workbench.
 * @param {Livery} livery @param {{ steer?: number }} [opts]
 */
export function createDisplayBuggy(livery, opts = {}) {
  const { chassis, wheels } = createBuggy(livery, { knobs: true, steer: opts.steer ?? 0.2 });
  const root = new THREE.Group();
  root.add(chassis);
  for (const w of wheels) root.add(w.pivot);
  return root;
}
