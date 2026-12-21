// Shared building blocks for vehicle models: materials, small mesh helpers, wheels and shocks.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Materials are cached by key so a whole car only compiles a handful of shader programs.
const cache = new Map();
const cached = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
export const MAT = {
  paint: (c, r = 0.3) => cached(`paint${c}/${r}`, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.07 })),
  rubber: () => cached('rubber', () => new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.9, metalness: 0, side: THREE.DoubleSide })),
  plastic: (c = 0x16181b, r = 0.55) => cached(`plastic${c}/${r}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.05 })),
  metal: (c = 0x2b2e33, r = 0.42) => cached(`metal${c}/${r}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.85 })),
  anod: (c) => cached(`anod${c}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.9 })),
  chrome: () => cached('chrome', () => new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.1, metalness: 1 })),
  glass: () => cached('glass', () => new THREE.MeshPhysicalMaterial({ color: 0x0b1016, roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide })),
  emit: (c, e, i = 2) => cached(`emit${c}/${e}/${i}`, () => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: i, roughness: 0.25 })),
};

export function mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; }
export function rbox(w, h, d, r, mat, seg = 2) {
  return mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)), mat);
}
export function cylX(r, len, mat, seg = 20) { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); return mesh(g, mat); }
const UP = V(0, 1, 0), DOWN = V(0, -1, 0), tmp = V(0, 0, 0);

// A rod between two points. `setEnds` re-aims and re-stretches it (used for suspension links).
export function rod(p1, p2, r, mat, seg = 10) {
  const m = mesh(new THREE.CylinderGeometry(r, r, 1, seg), mat);
  m.setEnds = (a, b) => {
    tmp.subVectors(b, a); const len = tmp.length();
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, tmp.normalize());
    m.scale.set(1, len, 1);
  };
  m.setEnds(p1, p2);
  return m;
}
export function tube(points, r, mat, closed = false, tension = 0.1) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), closed, 'catmullrom', tension);
  return mesh(new THREE.TubeGeometry(curve, Math.max(16, points.length * 8), r, 8, closed), mat);
}

class Helix extends THREE.Curve {
  constructor(r, len, turns) { super(); this.r = r; this.len = len; this.turns = turns; }
  getPoint(t, target = new THREE.Vector3()) { const a = t * this.turns * Math.PI * 2; return target.set(Math.cos(a) * this.r, -t * this.len, Math.sin(a) * this.r); }
}

// A coil-over shock that really telescopes: body fixed to the top mount, shaft and spring stretch to the bottom one.
export function shock(restLen, bodyMat, springMat, s = 1) {
  const g = new THREE.Group();
  const bodyLen = restLen * 0.56, top = 0.003 * s;
  const body = mesh(new THREE.CylinderGeometry(0.0074 * s, 0.0074 * s, bodyLen, 14), bodyMat); body.position.y = -bodyLen / 2 - top; g.add(body);
  const cap = mesh(new THREE.CylinderGeometry(0.0088 * s, 0.0088 * s, 0.006 * s, 14), bodyMat); cap.position.y = -top; g.add(cap);
  const collarY = -restLen * 0.22;
  const collar = mesh(new THREE.CylinderGeometry(0.0095 * s, 0.0095 * s, 0.003 * s, 14), bodyMat); collar.position.y = collarY; g.add(collar);
  const shaft = mesh(new THREE.CylinderGeometry(0.0026 * s, 0.0026 * s, 1, 8), MAT.chrome()); g.add(shaft);
  const spring = mesh(new THREE.TubeGeometry(new Helix(0.0108 * s, 1, 7), 110, 0.00155 * s, 5), springMat); spring.position.y = collarY - 0.002; g.add(spring);
  const seat = mesh(new THREE.CylinderGeometry(0.0105 * s, 0.0105 * s, 0.003 * s, 14), bodyMat); g.add(seat);
  const eyeTop = mesh(new THREE.SphereGeometry(0.0045 * s, 8, 6), MAT.plastic()); g.add(eyeTop);
  const eyeBot = mesh(new THREE.SphereGeometry(0.0045 * s, 8, 6), MAT.plastic()); g.add(eyeBot);
  const dir = V(0, 0, 0);
  g.setEnds = (upper, lower) => {
    dir.subVectors(lower, upper); const len = Math.max(dir.length(), bodyLen * 0.75);
    g.position.copy(upper); g.quaternion.setFromUnitVectors(DOWN, dir.normalize());
    const seatY = -len + 0.012 * s;
    seat.position.y = seatY; eyeBot.position.y = -len;
    spring.scale.y = Math.max(0.01, spring.position.y - seatY);
    const shaftTop = -top - bodyLen * 0.5; // shaft disappears up inside the body
    shaft.scale.y = Math.max(0.001, shaftTop + len); shaft.position.y = (shaftTop - len) / 2;
  };
  g.setEnds(V(0, 0, 0), V(0, -restLen, 0));
  return g;
}

// ---- wheels ---------------------------------------------------------------------------------
function carcass(R, w, rIn) {
  const sh = Math.min(w * 0.3, (R - rIn) * 0.42);
  const pts = [new THREE.Vector2(rIn, -w * 0.43), new THREE.Vector2(rIn + (R - rIn) * 0.4, -w * 0.5)];
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(R - sh + Math.cos(a) * sh, -w / 2 + sh + Math.sin(a) * sh)); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(R - sh + Math.cos(a) * sh, w / 2 - sh + Math.sin(a) * sh)); }
  pts.push(new THREE.Vector2(rIn + (R - rIn) * 0.4, w * 0.5), new THREE.Vector2(rIn, w * 0.43));
  const g = new THREE.LatheGeometry(pts, 48); g.rotateZ(Math.PI / 2); return g;
}
function treadLugs(R, w, o) {
  const n = o.n || 20, rows = o.rows || 2, lugH = o.lugH || 0.006;
  const lugW = o.lugW || w * 0.42, L = o.lugL || ((2 * Math.PI * R) / n) * 0.55;
  const base = new THREE.BoxGeometry(lugW, lugH * 1.6, L);
  const sideG = new THREE.BoxGeometry(0.0045, 0.013, L * 0.8);
  const geos = [];
  for (let r = 0; r < rows; r++) {
    const ax = rows === 1 ? 0 : (r / (rows - 1) - 0.5) * (w - lugW) * 0.97;
    for (let i = 0; i < n; i++) {
      const th = ((i + (r % 2 ? 0.5 : 0)) / n) * Math.PI * 2;
      geos.push(base.clone().applyMatrix4(new THREE.Matrix4().makeRotationX(th).multiply(new THREE.Matrix4().makeTranslation(ax, R - lugH * 0.2, 0))));
      if (o.side && (r === 0 || r === rows - 1)) {
        const sgn = r === 0 ? -1 : 1;
        geos.push(sideG.clone().applyMatrix4(new THREE.Matrix4().makeRotationX(th).multiply(new THREE.Matrix4().makeTranslation(sgn * (w / 2 - 0.0012), R - 0.009, 0))));
      }
    }
  }
  return mergeGeometries(geos);
}
function rim(R, w, o) {
  const g = new THREE.Group();
  const mat = o.mat, dark = MAT.metal(0x1a1b1e, 0.5);
  const barrel = new THREE.CylinderGeometry(R * 0.95, R * 0.95, w * 0.82, 28, 1, true); barrel.rotateZ(Math.PI / 2);
  g.add(mesh(barrel, cached('barrel', () => new THREE.MeshStandardMaterial({ color: 0x222326, metalness: 0.7, roughness: 0.45, side: THREE.DoubleSide }))));
  const back = mesh(new THREE.CircleGeometry(R * 0.95, 28), dark); back.rotation.y = Math.PI / 2; back.position.x = -w * 0.05; g.add(back);
  const lipG = new THREE.TorusGeometry(R * 0.965, R * 0.075, 8, 36); lipG.rotateY(Math.PI / 2);
  const lip = mesh(lipG, mat); lip.position.x = w * 0.4; g.add(lip);
  const ns = o.spokes || 6;
  const spokes = [];
  for (let i = 0; i < ns; i++) {
    const sg = new RoundedBoxGeometry(R * 0.16, R * 0.66, R * (o.spokeW || 0.2), 1, R * 0.05);
    sg.translate(w * 0.3, R * 0.55, 0); sg.rotateX((i / ns) * Math.PI * 2); spokes.push(sg);
  }
  g.add(mesh(mergeGeometries(spokes), mat));
  const hub = cylX(R * 0.3, w * 0.34, mat, 18); hub.position.x = w * 0.28; g.add(hub);
  const nut = cylX(R * 0.12, w * 0.2, MAT.chrome(), 6); nut.position.x = w * 0.44; g.add(nut);
  if (o.beadlock) {
    const ringG = new THREE.TorusGeometry(R * 0.86, R * 0.07, 6, 36); ringG.rotateY(Math.PI / 2);
    const ring = mesh(ringG, mat); ring.position.x = w * 0.44; g.add(ring);
    const bolts = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2; const b = new THREE.CylinderGeometry(R * 0.045, R * 0.045, w * 0.08, 6); b.rotateZ(Math.PI / 2);
      b.translate(w * 0.48, Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86); bolts.push(b);
    }
    g.add(mesh(mergeGeometries(bolts), MAT.chrome()));
  }
  return g;
}
// A wheel whose axle is the X axis. `mirror` flips it for the right-hand side so the rim face points outwards.
export function wheel(R, w, rimR, o, mirror = false) {
  const g = new THREE.Group();
  const tyre = [carcass(R, w, rimR * 0.98)];
  if (o.tread === 'lugs') tyre.push(treadLugs(R, w, o));
  // carcass is indexed (lathe) and lugs are indexed (rounded boxes): mergeGeometries needs matching attributes
  const merged = mergeGeometries(tyre.map((t) => { const n = t.index ? t.toNonIndexed() : t; n.deleteAttribute('uv'); return n; }));
  g.add(mesh(merged, MAT.rubber()));
  g.add(rim(rimR, w, o.rim));
  if (mirror) g.scale.x = -1;
  return g;
}

// ---- body shell helpers -----------------------------------------------------------------------
// Side profile in (z, y); 'ARCHES' in the list inserts the wheel-arch cut-outs.
export function profileShape(pts, arches) {
  const s = new THREE.Shape();
  let started = false;
  for (const p of pts) {
    if (p === 'ARCHES') { for (const a of arches) { s.lineTo(a.z - a.r, a.y); s.absarc(a.z, a.y, a.r, Math.PI, 0, true); } continue; }
    if (!started) { s.moveTo(p[0], p[1]); started = true; } else s.lineTo(p[0], p[1]);
  }
  return s;
}
export function extrudeBody(shape, width, mat, bevel = 0.006) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelSegments: 4, curveSegments: 16 });
  geo.rotateY(-Math.PI / 2); geo.translate((width - 2 * bevel) / 2, 0, 0);
  return mesh(geo, mat);
}
export function sidePanel(poly, x, mat) {
  const s = new THREE.Shape(); s.moveTo(poly[0][0], poly[0][1]); for (const p of poly.slice(1)) s.lineTo(p[0], p[1]);
  const g = new THREE.ShapeGeometry(s); g.rotateY(-Math.PI / 2);
  const m = mesh(g, mat); m.position.x = x; m.castShadow = false; return m;
}
export function slopePanel(p1, p2, width, mat, out = 0.0015, thick = 0.0016) {
  const dz = p2[0] - p1[0], dy = p2[1] - p1[1]; const len = Math.hypot(dz, dy);
  const b = Math.atan2(dy, dz); const nz = dy / len, ny = -dz / len;
  const m = rbox(width, thick, len, thick * 0.45, mat, 1);
  m.rotation.x = -b; m.position.set(0, (p1[1] + p2[1]) / 2 + ny * out, (p1[0] + p2[0]) / 2 + nz * out);
  m.castShadow = false; return m;
}
export function flare(cz, cy, r, x, tubeR, mat) {
  const g = new THREE.TorusGeometry(r, tubeR, 6, 20, Math.PI); g.rotateY(Math.PI / 2);
  const m = mesh(g, mat); m.position.set(x, cy, cz); m.scale.x = 1.6; return m;
}

// ---- baking -----------------------------------------------------------------------------------
// Collapse every mesh inside `group` into one mesh per material. A car built from ~150 little parts
// then draws in a couple of dozen calls, which matters a lot on phones.
export function bake(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const m4 = new THREE.Matrix4();
  group.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    m4.multiplyMatrices(inv, o.matrixWorld);
    g.applyMatrix4(m4);
    if (m4.determinant() < 0) { // mirrored part: flip the triangle winding back
      for (const attr of [g.attributes.position, g.attributes.normal]) {
        const a = attr.array;
        for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; }
      }
    }
    const key = o.material.uuid + (o.castShadow ? 'c' : 'n');
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, geos: [] });
    buckets.get(key).geos.push(g);
  });
  const out = new THREE.Group();
  for (const b of buckets.values()) {
    const merged = new THREE.Mesh(mergeGeometries(b.geos), b.mat);
    merged.castShadow = b.cast; merged.receiveShadow = true;
    out.add(merged);
    for (const g of b.geos) g.dispose();
  }
  return out;
}
