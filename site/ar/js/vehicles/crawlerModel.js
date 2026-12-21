// The rock crawler you see. Built from primitives in code; every moving part (chassis, two axles,
// four wheels, four shocks, six links) follows the physics bodies each frame.
import * as THREE from 'three';
import { V, MAT, mesh, rbox, cylX, rod, tube, shock, wheel, profileShape, extrudeBody, sidePanel, slopePanel, flare, bake } from './parts.js';

export function createCrawlerModel(spec, { color = 0xc4450e } = {}) {
  const R = spec.wheelRadius, wb = spec.wheelbase, tw = spec.track, rimR = spec.rimRadius;
  const root = new THREE.Group();
  const paint = MAT.paint(color), black = MAT.plastic(), steel = MAT.metal(0x26292e, 0.5);
  const gold = MAT.anod(0xd9a62e), springBlack = MAT.metal(0x15161a, 0.35), linkMat = MAT.metal(0xb7bcc4, 0.3);

  // ---- chassis (origin: midway between the axle centres at ride height) -------------------
  const chassis = new THREE.Group(); root.add(chassis);
  const raw = new THREE.Group(); // scratch copy of the chassis parts; baked into `chassis` below
  const frame = new THREE.Group(); frame.position.y = 0.058; raw.add(frame);
  for (const sx of [1, -1]) { const rail = rbox(0.006, 0.028, 0.42, 0.002, steel); rail.position.set(sx * 0.034, -0.012, 0); frame.add(rail); }
  const skid = rbox(0.07, 0.012, 0.09, 0.004, black); skid.position.set(0, -0.045, 0); frame.add(skid);
  const motor = cylX(0.017, 0.05, MAT.metal(0x9aa0a8, 0.3)); motor.rotation.y = Math.PI / 2; motor.position.set(0, -0.016, 0.07); frame.add(motor);

  const body = new THREE.Group(); body.position.y = 0.003; raw.add(body);
  const arches = [{ z: -wb / 2, y: 0.075, r: 0.072 }, { z: wb / 2, y: 0.075, r: 0.072 }];
  const prof = [[0.228, 0.08], [0.236, 0.125], [0.229, 0.148], [0.07, 0.16], [0.016, 0.232], [-0.073, 0.236], [-0.085, 0.153], [-0.222, 0.153], [-0.228, 0.086], 'ARCHES', [0.228, 0.08]];
  const bodyW = 0.198;
  body.add(extrudeBody(profileShape(prof, arches), bodyW, paint, 0.007));
  const sx0 = bodyW / 2 + 0.0004;
  for (const sx of [1, -1]) {
    body.add(sidePanel([[0.062, 0.166], [0.018, 0.224], [-0.026, 0.226], [-0.026, 0.166]], sx * sx0, MAT.glass()));
    body.add(sidePanel([[-0.034, 0.166], [-0.034, 0.226], [-0.066, 0.228], [-0.074, 0.166]], sx * sx0, MAT.glass()));
    const handle = rbox(0.002, 0.004, 0.014, 0.001, black, 1); handle.position.set(sx * (sx0 + 0.001), 0.152, -0.01); body.add(handle);
    const mirror = rbox(0.016, 0.011, 0.008, 0.003, black, 1); mirror.position.set(sx * (sx0 + 0.008), 0.168, 0.058); body.add(mirror);
    body.add(flare(wb / 2, 0.075, 0.074, sx * (sx0 + 0.002), 0.0065, black));
    body.add(flare(-wb / 2, 0.075, 0.074, sx * (sx0 + 0.002), 0.0065, black));
    body.add(tube([[sx * (sx0 + 0.006), 0.085, 0.07], [sx * (sx0 + 0.009), 0.082, 0.0], [sx * (sx0 + 0.006), 0.085, -0.07]], 0.0045, black)); // rock slider
    const trayRail = rbox(0.006, 0.026, 0.13, 0.002, paint, 1); trayRail.position.set(sx * (bodyW / 2 - 0.003), 0.166, -0.155); body.add(trayRail);
    const hl = mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.004, 18), MAT.emit(0xffffff, 0xfff1cf, 1.6)); hl.rotation.x = Math.PI / 2; hl.position.set(sx * 0.068, 0.133, 0.2375); body.add(hl);
    const hlRing = mesh(new THREE.TorusGeometry(0.0108, 0.0022, 6, 18), MAT.chrome()); hlRing.position.set(sx * 0.068, 0.133, 0.238); body.add(hlRing);
    const tail = rbox(0.016, 0.026, 0.004, 0.0015, MAT.emit(0xff3b2f, 0xff1c10, 0.9), 1); tail.position.set(sx * 0.082, 0.128, -0.2295); body.add(tail);
    const fog = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 12), MAT.emit(0xffffff, 0xffe7b0, 1.2)); fog.rotation.x = Math.PI / 2; fog.position.set(sx * 0.07, 0.093, 0.26); body.add(fog);
    body.add(tube([[sx * 0.075, 0.24, 0.018], [sx * 0.082, 0.25, 0.0], [sx * 0.082, 0.25, -0.06], [sx * 0.075, 0.24, -0.07]], 0.0028, black)); // roof rack sides
    body.add(tube([[sx * 0.085, 0.235, -0.09], [sx * 0.085, 0.235, -0.13], [sx * 0.083, 0.17, -0.21]], 0.0035, black)); // cage over the tray
  }
  body.add(slopePanel([0.068, 0.164], [0.019, 0.228], bodyW - 0.022, MAT.glass(), 0.0018)); // windscreen
  body.add(slopePanel([-0.0855, 0.158], [-0.0745, 0.228], bodyW - 0.03, MAT.glass(), 0.0018)); // rear glass
  const tailgate = rbox(bodyW - 0.006, 0.026, 0.006, 0.002, paint, 1); tailgate.position.set(0, 0.166, -0.222); body.add(tailgate);
  const liner = rbox(bodyW - 0.018, 0.003, 0.128, 0.001, MAT.plastic(0x202226, 0.85), 1); liner.position.set(0, 0.1545, -0.155); body.add(liner);
  const grille = rbox(0.09, 0.03, 0.006, 0.002, black, 1); grille.position.set(0, 0.134, 0.238); body.add(grille);
  for (let i = 0; i < 4; i++) { const slat = rbox(0.076, 0.0028, 0.003, 0.001, MAT.metal(0x0c0c0d, 0.6), 1); slat.position.set(0, 0.123 + i * 0.0072, 0.2412); body.add(slat); }
  const bumper = rbox(0.21, 0.022, 0.026, 0.004, black); bumper.position.set(0, 0.093, 0.246); body.add(bumper);
  const winch = cylX(0.011, 0.07, steel); winch.position.set(0, 0.112, 0.252); body.add(winch);
  const drum = cylX(0.0085, 0.035, MAT.plastic(0x3a3d42, 0.8)); drum.position.set(0, 0.112, 0.262); body.add(drum);
  const hook = mesh(new THREE.TorusGeometry(0.006, 0.0018, 6, 12), MAT.chrome()); hook.position.set(0, 0.1, 0.268); body.add(hook);
  const lightBar = rbox(0.16, 0.012, 0.016, 0.003, black, 1); lightBar.position.set(0, 0.246, 0.012); body.add(lightBar);
  for (let i = 0; i < 6; i++) { const cell = rbox(0.019, 0.008, 0.002, 0.001, MAT.emit(0xffffff, 0xfff6e0, 1.4), 1); cell.position.set(-0.0525 + i * 0.021, 0.246, 0.0205); body.add(cell); }
  for (const z of [0.0, -0.035, -0.065]) body.add(rod(V(-0.082, 0.25, z), V(0.082, 0.25, z), 0.0025, black, 6));
  const jerry = rbox(0.03, 0.04, 0.05, 0.004, MAT.paint(0x4a5a2c, 0.6)); jerry.position.set(0.04, 0.27, -0.035); body.add(jerry);
  const board = rbox(0.05, 0.004, 0.11, 0.002, MAT.paint(0xf0b324, 0.5), 1); board.position.set(-0.035, 0.254, -0.03); body.add(board);
  body.add(rod(V(-0.085, 0.235, -0.13), V(0.085, 0.235, -0.13), 0.0035, black, 6));
  const tyreSpec = { tread: 'lugs', n: 18, rows: 2, lugH: 0.0065, side: true, rim: { mat: MAT.metal(0x1b1c1f, 0.45), beadlock: true, spokes: 6, spokeW: 0.22 } };
  const spare = wheel(R * 0.92, 0.042, rimR * 0.92, tyreSpec);
  spare.rotation.z = Math.PI / 2; spare.rotation.x = 0.25; spare.position.set(0.0, 0.18, -0.165); body.add(spare);
  body.add(rod(V(-0.07, 0.17, -0.2), V(-0.074, 0.36, -0.215), 0.0011, black, 5)); // antenna
  const flag = rbox(0.0012, 0.016, 0.026, 0.0004, MAT.paint(0xf2c400, 0.5), 1); flag.position.set(-0.074, 0.352, -0.229); body.add(flag);

  chassis.add(bake(raw));

  // ---- axles and wheels ------------------------------------------------------------------
  const axles = [], wheels = [];
  for (let a = 0; a < 2; a++) {
    const axle = new THREE.Group(); root.add(axle); axles.push(axle);
    const ax = new THREE.Group(); // scratch
    ax.add(cylX(0.0095, tw - 0.05, steel));
    const diff = mesh(new THREE.SphereGeometry(0.023, 16, 12), steel); diff.scale.set(0.85, 1, 1.05); diff.position.x = 0.022; ax.add(diff);
    const cover = mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.01, 16), MAT.metal(0x8a8f96, 0.3)); cover.rotation.x = Math.PI / 2; cover.position.set(0.022, 0, a === 0 ? 0.02 : -0.02); ax.add(cover);
    for (const sx of [1, -1]) { const hub = cylX(0.014, 0.018, steel, 12); hub.position.x = sx * (tw / 2 - 0.03); ax.add(hub); }
    axle.add(bake(ax));
    for (const sx of [1, -1]) {
      // the wheel goes inside a holder before baking so the right-hand side keeps its mirror flip
      const holder = new THREE.Group(); holder.add(wheel(R, spec.wheelWidth, rimR, tyreSpec, sx < 0));
      const w = new THREE.Group(); w.add(bake(holder)); root.add(w); wheels.push(w);
    }
  }

  // ---- shocks and links (re-aimed every frame) ----------------------------------------------
  const su = spec.shock.upper, sl = spec.shock.lower;
  const struts = [], links = [];
  for (let a = 0; a < 2; a++) {
    const zs = a === 0 ? 1 : -1;
    for (const sx of [1, -1]) {
      const upper = V(sx * su[0], su[1], zs * su[2]), lower = V(sx * sl[0], sl[1], sl[2]);
      const rest = upper.distanceTo(V(lower.x, lower.y, zs * wb / 2));
      const s = shock(rest, gold, springBlack); root.add(s);
      struts.push({ obj: s, axle: a, upper, lower });
      const l = rod(V(0, 0, 0), V(0, 1, 0), 0.0034, linkMat, 8); root.add(l);
      links.push({ obj: l, axle: a, from: V(sx * 0.03, 0.028, zs * 0.03), to: V(sx * 0.045, -0.012, 0) });
    }
    const top = rod(V(0, 0, 0), V(0, 1, 0), 0.0034, linkMat, 8); root.add(top);
    links.push({ obj: top, axle: a, from: V(0, 0.053, zs * 0.045), to: V(0.022, 0.015, 0) });
  }

  const p1 = V(0, 0, 0), p2 = V(0, 0, 0);
  const follow = (obj, b) => { const t = b.translation(), r = b.rotation(); obj.position.set(t.x, t.y, t.z); obj.quaternion.set(r.x, r.y, r.z, r.w); };
  function sync(rig) {
    const b = rig.bodies;
    follow(chassis, b.chassis); follow(axles[0], b.axleF); follow(axles[1], b.axleR);
    for (let i = 0; i < 4; i++) follow(wheels[i], rig.wheels[i]);
    for (const s of struts) {
      p1.copy(s.upper).applyQuaternion(chassis.quaternion).add(chassis.position);
      p2.copy(s.lower).applyQuaternion(axles[s.axle].quaternion).add(axles[s.axle].position);
      s.obj.setEnds(p1, p2);
    }
    for (const l of links) {
      p1.copy(l.from).applyQuaternion(chassis.quaternion).add(chassis.position);
      p2.copy(l.to).applyQuaternion(axles[l.axle].quaternion).add(axles[l.axle].position);
      l.obj.setEnds(p1, p2);
    }
  }

  function dispose() {
    root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    root.removeFromParent();
  }
  return { root, chassis, axles, wheels, sync, dispose };
}
