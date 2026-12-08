// The tinker shed: Colorbond walls, roller door, workbench with your buggy on
// it, pegboard of tools. The main menu camera lives in here. Shed frame: the
// roller door is in the wall at z = SHED.z0, facing -Z; floor at y = 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { SHED } from '../config/props/index.js';
import { LIVERIES } from '../config/vehicles.js';
import { createDisplayBuggy, createWheel } from './models/buggy.js';
import { boxUVsInMetres } from './materials.js';
import * as TX from './textures.js';
import { rng, valueNoise, fbm } from '../core/math.js';

/** @typedef {import('./props/index.js').BuildContext} BuildContext */

/** Where the display buggy sits on the bench, and its heading (shed frame). */
export const BENCH_BUGGY = { pos: new THREE.Vector3(1.06, SHED.bench.top + 0.003, -1.72), yaw: -2.88 };

/** @param {BuildContext} ctx */
export function buildShed(ctx) {
  const { materials, detail } = ctx;
  const S = SHED, B = S.bench, t = S.wall, h = S.wallHeight, D = S.door;
  const group = new THREE.Group();
  group.name = 'shed';
  const add = (/** @type {THREE.Object3D} */ o, cast = true) => {
    o.traverse((m) => { if (/** @type {THREE.Mesh} */ (m).isMesh) { m.castShadow = cast; m.receiveShadow = true; } });
    group.add(o);
    return o;
  };
  const steel = materials.get('steel');
  const wallBox = (/** @type {number} */ w, /** @type {number} */ hh, /** @type {number} */ d, /** @type {number[]} */ p) => {
    const m = new THREE.Mesh(boxUVsInMetres(new THREE.BoxGeometry(w, hh, d), w, hh, d, 1.5), steel);
    m.position.set(p[0], p[1], p[2]);
    return add(m);
  };

  // walls, roof and roller door
  wallBox(D.x0 - S.x0, h, t, [(S.x0 + D.x0) / 2, h / 2, S.z0 - t / 2]);
  wallBox(S.x1 - D.x1, h, t, [(D.x1 + S.x1) / 2, h / 2, S.z0 - t / 2]);
  wallBox(D.x1 - D.x0, h - D.height, t, [(D.x0 + D.x1) / 2, (h + D.height) / 2, S.z0 - t / 2]);
  wallBox(S.x1 - S.x0 + 2 * t, h, t, [(S.x0 + S.x1) / 2, h / 2, S.z1 + t / 2]);
  wallBox(t, h, S.z1 - S.z0, [S.x0 - t / 2, h / 2, (S.z0 + S.z1) / 2]);
  wallBox(t, h, S.z1 - S.z0, [S.x1 + t / 2, h / 2, (S.z0 + S.z1) / 2]);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(S.x1 - S.x0 + 0.5, 0.05, S.z1 - S.z0 + 0.5), materials.get('roof'));
  roof.position.set((S.x0 + S.x1) / 2, h + 0.12, (S.z0 + S.z1) / 2);
  roof.rotation.x = -0.06;
  add(roof);
  for (const x of [D.x0 - 0.03, D.x1 + 0.03]) {
    const guide = new THREE.Mesh(new THREE.BoxGeometry(0.06, D.height, 0.09), materials.get('steelDark'));
    guide.position.set(x, D.height / 2, S.z0 + 0.02);
    add(guide);
  }
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, D.x1 - D.x0 + 0.2, 24), materials.get('steelDark'));
  drum.rotation.z = Math.PI / 2;
  drum.position.set((D.x0 + D.x1) / 2, D.height + 0.12, S.z0 + 0.22);
  add(drum);

  // pegboard and tools, left of the door
  const pegW = D.x0 - S.x0 - 0.12, pegH = 1.25;
  const pegTex = TX.pegboardTexture().clone();
  pegTex.repeat.set(pegW / 0.2, pegH / 0.2);
  pegTex.needsUpdate = true;
  const peg = new THREE.Mesh(new THREE.BoxGeometry(pegW, pegH, 0.012), new THREE.MeshStandardMaterial({ map: pegTex, roughness: 0.8 }));
  peg.position.set(S.x0 + pegW / 2, 0.98 + pegH / 2, S.z0 + 0.01);
  add(peg, false);
  add(buildTools(materials, S.z0 + 0.03));

  // workbench
  const benchTop = new THREE.Mesh(
    new RoundedBoxGeometry(B.x1 - B.x0, B.thickness, B.z1 - B.z0, 3, 0.006),
    new THREE.MeshStandardMaterial({ map: TX.benchTopTexture(materials.size), roughness: 0.74 }),
  );
  benchTop.position.set((B.x0 + B.x1) / 2, B.top - B.thickness / 2, (B.z0 + B.z1) / 2);
  add(benchTop);
  const pine = materials.get('timber');
  const rail = new THREE.Mesh(new RoundedBoxGeometry(B.x1 - B.x0, 0.12, 0.045, 2, 0.006), pine);
  rail.position.set(benchTop.position.x, B.top - 0.115, B.z1 - 0.03);
  add(rail);
  const legGeo = new RoundedBoxGeometry(0.07, B.top - B.thickness, 0.07, 2, 0.006);
  for (const x of [B.x0 + 0.08, B.x1 - 0.08]) {
    for (const z of [B.z0 + 0.06, B.z1 - 0.06]) {
      const leg = new THREE.Mesh(legGeo, pine);
      leg.position.set(x, (B.top - B.thickness) / 2, z);
      add(leg);
    }
  }
  const shelf = new THREE.Mesh(new RoundedBoxGeometry(B.x1 - B.x0 - 0.1, 0.03, B.z1 - B.z0 - 0.1, 2, 0.005), pine);
  shelf.position.set(benchTop.position.x, 0.235, benchTop.position.z);
  add(shelf);

  add(buildBenchProps(materials, detail));

  // your buggy on the bench
  const hero = createDisplayBuggy(LIVERIES.orange, { steer: 0.22 });
  hero.position.copy(BENCH_BUGGY.pos);
  hero.rotation.y = BENCH_BUGGY.yaw;
  add(hero);

  // light: a fluorescent batten, plus the glow of the open door
  if (detail === 'high') {
    RectAreaLightUniformsLib.init();
    const tube = new THREE.RectAreaLight(0xf0f4ff, 4, 1.3, 0.12);
    tube.position.set(0.5, h - 0.08, -1.3);
    tube.lookAt(0.5, 0, -1.3);
    group.add(tube);
    const glow = new THREE.RectAreaLight(0xffcf9a, 3.2, D.x1 - D.x0, D.height * 0.95);
    glow.position.set((D.x0 + D.x1) / 2, D.height / 2, S.z0 + 0.08);
    glow.lookAt((D.x0 + D.x1) / 2, D.height / 2, 5);
    group.add(glow);
  } else {
    const lamp = new THREE.PointLight(0xfff1dd, 2.2, 6, 1.6);
    lamp.position.set(0.3, 2.1, -1.0);
    group.add(lamp);
  }
  const batten = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.1), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f7ff, emissiveIntensity: 2 }));
  batten.position.set(0.5, h - 0.05, -1.3);
  group.add(batten);

  if (detail === 'high') group.add(buildDust(D, S.z0));
  return group;
}

/** Spanners, screwdrivers, a hammer and pliers hanging on the pegboard. @param {import('./materials.js').Materials} materials @param {number} wallZ */
function buildTools(materials, wallZ) {
  const tools = new THREE.Group();
  const steel = materials.get('steelTool');
  const handles = [0xff6a13, 0x15161a, 0xc0261b, 0xff6a13, 0xe8b21c, 0x15161a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
  const extrude = (/** @type {THREE.Shape} */ s) => new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 1 });
  for (let i = 0; i < 7; i++) {
    const len = 0.13 + i * 0.022, wid = 0.012 + i * 0.0018;
    const ring = new THREE.Shape(); ring.absarc(0, len / 2, wid * 1.25, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.absarc(0, len / 2, wid * 0.65, 0, Math.PI * 2, true); ring.holes.push(hole);
    const handle = new THREE.Shape();
    handle.moveTo(-wid * 0.45, len / 2 - wid); handle.lineTo(wid * 0.45, len / 2 - wid);
    handle.lineTo(wid * 0.38, -len / 2 + wid); handle.lineTo(-wid * 0.38, -len / 2 + wid); handle.closePath();
    const jaw = new THREE.Shape();
    jaw.moveTo(-wid * 1.1, -len / 2 + wid); jaw.lineTo(wid * 1.1, -len / 2 + wid); jaw.lineTo(wid * 1.25, -len / 2 - wid * 0.6);
    jaw.lineTo(wid * 0.45, -len / 2 - wid * 0.6); jaw.lineTo(wid * 0.45, -len / 2 + wid * 0.05); jaw.lineTo(-wid * 0.45, -len / 2 + wid * 0.05);
    jaw.lineTo(-wid * 0.45, -len / 2 - wid * 0.6); jaw.lineTo(-wid * 1.25, -len / 2 - wid * 0.6); jaw.closePath();
    const sp = new THREE.Group();
    for (const s of [ring, handle, jaw]) sp.add(new THREE.Mesh(extrude(s), steel));
    sp.position.set(0.3 + i * 0.068, 1.27 - len / 2 + 0.05, wallZ + 0.01);
    sp.rotation.z = (i % 2 ? 1 : -1) * 0.04;
    tools.add(sp);
  }
  for (let i = 0; i < 6; i++) {
    const sd = new THREE.Group();
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.1, 6), handles[i]);
    grip.position.y = 0.05;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.09 + (i % 3) * 0.04, 8), steel);
    shaft.position.y = -0.045 - (i % 3) * 0.02;
    sd.add(grip, shaft);
    sd.position.set(-0.45 + i * 0.07, 1.22, wallZ + 0.03);
    tools.add(sd);
  }
  const hammer = new THREE.Group();
  hammer.add(new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.3, 0.022, 2, 0.008), new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.6 })));
  const head = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.032, 0.03, 2, 0.006), steel);
  head.position.y = 0.16;
  hammer.add(head);
  hammer.position.set(-0.05, 1.2, wallZ + 0.025);
  hammer.rotation.z = 0.06;
  tools.add(hammer);
  for (let i = 0; i < 3; i++) {
    const pl = new THREE.Group();
    const a = new THREE.Mesh(new RoundedBoxGeometry(0.016, 0.13, 0.01, 2, 0.004), handles[i === 1 ? 0 : 2]);
    const b = a.clone();
    a.position.set(-0.012, -0.03, 0); a.rotation.z = 0.12;
    b.position.set(0.012, -0.03, 0); b.rotation.z = -0.12;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.07, 8), steel);
    nose.position.y = 0.06;
    pl.add(a, b, nose);
    pl.position.set(-1.3 + i * 0.07, 1.36, wallZ + 0.02);
    tools.add(pl);
  }
  return tools;
}

/** Battery, spare wheel, drivers, rag, mug, parts tray and mat. @param {import('./materials.js').Materials} materials @param {string} detail */
function buildBenchProps(materials, detail) {
  const top = SHED.bench.top;
  const props = new THREE.Group();
  const mat = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.003, 0.45, 2, 0.0012), new THREE.MeshStandardMaterial({ map: TX.cuttingMatTexture(), roughness: 0.72 }));
  mat.position.set(1.06, top + 0.0015, -1.72);
  mat.rotation.y = 0.18;
  props.add(mat);

  const caseMat = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.38 });
  const label = new THREE.MeshStandardMaterial({ map: TX.batteryLabelTexture(), roughness: 0.4 });
  const lipo = new THREE.Mesh(new RoundedBoxGeometry(0.138, 0.025, 0.047, 3, 0.004), [caseMat, caseMat, label, caseMat, caseMat, caseMat]);
  lipo.position.set(0.66, top + 0.0125, -1.6);
  lipo.rotation.y = -0.45;
  props.add(lipo);

  const spare = createWheel(LIVERIES.orange.accent, detail !== 'low');
  spare.rotation.x = -Math.PI / 2;
  spare.position.set(1.56, top + 0.0225, -2.0);
  props.add(spare);

  const driverMats = [0xff6a13, 0x15161a, 0xff6a13].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }));
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Group();
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.085, 16), driverMats[i]);
    grip.position.y = 0.0425;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0017, 0.0017, 0.07, 6), materials.get('steelTool'));
    shaft.position.y = 0.12;
    d.add(grip, shaft);
    d.rotation.set(0, 0.5 + i * 0.05, -Math.PI / 2);
    d.position.set(0.86 + i * 0.012, top + 0.0105, -1.27 + i * 0.026);
    props.add(d);
  }

  const ragGeo = new THREE.PlaneGeometry(0.34, 0.27, 40, 32);
  ragGeo.rotateX(-Math.PI / 2);
  const rn = valueNoise(91), rp = ragGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i), z = rp.getZ(i);
    const fold = Math.max(0, fbm(rn, x * 9 + 3, z * 9 + 5, 4) - 0.42) * 0.07;
    const edge = Math.min(1, (0.17 - Math.abs(x)) * 18, (0.135 - Math.abs(z)) * 18);
    rp.setY(i, fold * Math.max(0.15, edge) + 0.001);
  }
  ragGeo.computeVertexNormals();
  const rag = new THREE.Mesh(ragGeo, new THREE.MeshStandardMaterial({ map: TX.ragTexture(), roughness: 0.95, side: THREE.DoubleSide }));
  rag.position.set(0.42, top, -1.86);
  rag.rotation.y = 0.5;
  props.add(rag);

  const enamel = new THREE.MeshPhysicalMaterial({ color: 0xf1eee6, roughness: 0.18, clearcoat: 0.6 });
  const mug = new THREE.Group();
  mug.add(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.038, 0], [0.04, 0.004], [0.04, 0.08], [0.036, 0.08], [0.036, 0.006]].map(([a, b]) => new THREE.Vector2(a, b)), 32), enamel));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0025, 6, 32), new THREE.MeshStandardMaterial({ color: 0x1d2a3a, roughness: 0.3 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.08;
  mug.add(rim);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 16, Math.PI * 1.2), enamel);
  handle.position.set(0.042, 0.042, 0);
  handle.rotation.z = -Math.PI * 0.6;
  mug.add(handle);
  mug.position.set(0.5, top, -2.06);
  props.add(mug);

  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.016, 32, 1, true), materials.get('steelTool'));
  tray.position.set(0.82, top + 0.008, -1.98);
  const trayBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.002, 32), materials.get('steelTool'));
  trayBase.position.set(0.82, top + 0.001, -1.98);
  props.add(tray, trayBase);
  const r = rng(7);
  const screwGeo = new THREE.CylinderGeometry(0.0016, 0.0016, 0.012, 6);
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Mesh(screwGeo, materials.get('galv'));
    const a = r() * Math.PI * 2, rad = r() * 0.04;
    s.position.set(0.82 + Math.cos(a) * rad, top + 0.004, -1.98 + Math.sin(a) * rad);
    s.rotation.set(Math.PI / 2, 0, r() * Math.PI);
    props.add(s);
  }
  return props;
}

/** Dust drifting in the light from the door. @param {typeof SHED.door} door @param {number} z0 */
function buildDust(door, z0) {
  const n = 500, pos = new Float32Array(n * 3), r = rng(99);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = door.x0 - 0.3 + r() * (door.x1 - door.x0 + 0.3);
    pos[i * 3 + 1] = 0.95 + r() * 1.2;
    pos[i * 3 + 2] = z0 + 0.05 + r() * 1.5;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(g, new THREE.PointsMaterial({
    map: TX.softDotTexture(), size: 0.0045, color: 0xffd9a8, transparent: true, opacity: 0.5,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  dust.name = 'dust';
  return dust;
}
